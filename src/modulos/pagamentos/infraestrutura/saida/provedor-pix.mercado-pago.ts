import { z } from 'zod';

import { rotaReceberWebhookPixMercadoPago } from '../../../../contratos';
import type { ConfiguracaoMercadoPago } from '../../../../compartilhado/configuracao/configuracao';
import { comTempoLimite } from '../../../../compartilhado/tempo/com-tempo-limite';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import {
  CodigoRecusado,
  CredenciaisRecusadas,
  EstornoRecusado,
  ProvedorIndisponivel,
  type Cobranca,
  type CredenciaisProvedor,
  type CredenciaisRenovadas,
  type NotificacaoValidada,
  type NovaCobranca,
  type PagamentoConsultado,
  type ProvedorPix,
  type RequisicaoNotificacao,
} from '../../aplicacao/portas/provedor-pix.porta';
import {
  assinaturaMercadoPagoValida,
  centavosParaReais,
  converterStatusPagamento,
  reaisParaCentavos,
} from './conversoes-mercado-pago';

/** Tempo máximo de cada chamada ao provedor (seção 11.14, suposição da seção 12.1). */
export const TEMPO_LIMITE_PROVEDOR_MS = 10_000;

/** Código do Mercado Pago para "pagamento já estornado" (documentação de estornos). */
const CODIGO_JA_ESTORNADO = '4296';

interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
}

interface Chamada {
  readonly metodo: 'GET' | 'POST';
  readonly caminho: string;
  readonly corpo?: unknown;
  readonly tokenAcesso?: string;
  readonly chaveIdempotencia?: string;
}

const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
});
const tokensComContaSchema = tokensSchema.extend({
  user_id: z.union([z.number(), z.string()]),
});
const cobrancaSchema = z.object({
  id: z.union([z.number(), z.string()]),
  date_of_expiration: z.string(),
  point_of_interaction: z.object({
    transaction_data: z.object({ qr_code: z.string().min(1) }),
  }),
});
const pagamentoSchema = z.object({
  status: z.string(),
  transaction_amount: z.number(),
});
const erroEstornoSchema = z.object({
  cause: z.array(z.object({ code: z.union([z.number(), z.string()]) })),
});

/** O primeiro valor de um parâmetro que pode vir repetido (cabeçalho ou query). */
function textoUnico(valor: unknown): string | undefined {
  const primeiro: unknown = Array.isArray(valor) ? valor[0] : valor;
  return typeof primeiro === 'string' ? primeiro : undefined;
}

function respostaJaEstornado(corpo: unknown): boolean {
  const erro = erroEstornoSchema.safeParse(corpo);
  return (
    erro.success &&
    erro.data.cause.some(({ code }) => String(code) === CODIGO_JA_ESTORNADO)
  );
}

/**
 * Mercado Pago como provedor PIX (seção 11.14; RF29, RNF05, RNF08). Único lugar que conhece URL,
 * cabeçalho, campo e status do Mercado Pago (requisito novo do dono, seção 12.5). Usa o `fetch`
 * do Node, sem o SDK oficial.
 */
export class ProvedorPixMercadoPago implements ProvedorPix {
  readonly nome = 'mercado_pago';

  constructor(
    private readonly configuracao: ConfiguracaoMercadoPago,
    private readonly urlApiPublica: string,
    private readonly relogio: Relogio,
    private readonly tempoLimiteMs: number = TEMPO_LIMITE_PROVEDOR_MS,
  ) {}

  montarUrlAutorizacao(estado: string, urlRetorno: string): string {
    const consulta = new URLSearchParams({
      client_id: this.configuracao.idCliente,
      response_type: 'code',
      platform_id: 'mp',
      state: estado,
      redirect_uri: urlRetorno,
    });
    return `${this.configuracao.urlAutorizacao}?${consulta.toString()}`;
  }

  async trocarCodigo(
    codigo: string,
    urlRetorno: string,
  ): Promise<CredenciaisProvedor> {
    const resposta = await this.chamarToken({
      grant_type: 'authorization_code',
      code: codigo,
      redirect_uri: urlRetorno,
    });
    if (resposta.status >= 400) throw new CodigoRecusado();
    const tokens = this.ler(tokensComContaSchema, resposta);
    return { idConta: String(tokens.user_id), ...this.credenciaisDe(tokens) };
  }

  async renovarCredenciais(
    tokenRenovacao: string,
  ): Promise<CredenciaisRenovadas> {
    const resposta = await this.chamarToken({
      grant_type: 'refresh_token',
      refresh_token: tokenRenovacao,
    });
    if (resposta.status >= 400) throw new CredenciaisRecusadas();
    return this.credenciaisDe(this.ler(tokensSchema, resposta));
  }

  async criarCobranca(
    tokenAcesso: string,
    cobranca: NovaCobranca,
  ): Promise<Cobranca> {
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: '/v1/payments',
      tokenAcesso,
      chaveIdempotencia: cobranca.chaveIdempotencia,
      corpo: {
        transaction_amount: centavosParaReais(cobranca.valor),
        description: cobranca.descricao,
        payment_method_id: 'pix',
        payer: { email: this.configuracao.emailPagador },
        notification_url:
          this.urlApiPublica + rotaReceberWebhookPixMercadoPago.caminho,
        external_reference: cobranca.referencia,
        date_of_expiration: cobranca.expiraEm
          .toISOString()
          .replace('Z', '+00:00'),
      },
    });
    this.recusarCredenciais(resposta);
    const dados = this.ler(cobrancaSchema, resposta);
    return {
      idExterno: String(dados.id),
      copiaECola: dados.point_of_interaction.transaction_data.qr_code,
      expiraEm: this.dataDe(dados.date_of_expiration),
    };
  }

  async consultarPagamento(
    tokenAcesso: string,
    idExterno: string,
  ): Promise<PagamentoConsultado> {
    const resposta = await this.chamar({
      metodo: 'GET',
      caminho: `/v1/payments/${encodeURIComponent(idExterno)}`,
      tokenAcesso,
    });
    this.recusarCredenciais(resposta);
    const dados = this.ler(pagamentoSchema, resposta);
    return {
      situacao: converterStatusPagamento(dados.status),
      valor: reaisParaCentavos(dados.transaction_amount),
    };
  }

  async estornar(
    tokenAcesso: string,
    idExterno: string,
    chaveIdempotencia: string,
  ): Promise<void> {
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: `/v1/payments/${encodeURIComponent(idExterno)}/refunds`,
      tokenAcesso,
      chaveIdempotencia,
      corpo: {},
    });
    this.recusarCredenciais(resposta);
    if (resposta.status < 300 || respostaJaEstornado(resposta.corpo)) return;
    throw new EstornoRecusado();
  }

  validarNotificacao({
    cabecalhos,
    consulta,
  }: RequisicaoNotificacao): NotificacaoValidada {
    const idDados = textoUnico(consulta['data.id']);
    const valida = assinaturaMercadoPagoValida({
      segredo: this.configuracao.segredoWebhook,
      assinatura: textoUnico(cabecalhos['x-signature']),
      idRequisicao: textoUnico(cabecalhos['x-request-id']),
      idDados,
    });
    if (!valida || idDados === undefined) return { tipo: 'invalida' };
    if (textoUnico(consulta['type']) !== 'payment') return { tipo: 'ignorar' };
    return { tipo: 'pagamento', idExterno: idDados };
  }

  private chamarToken(corpo: Record<string, string>): Promise<Resposta> {
    return this.chamar({
      metodo: 'POST',
      caminho: '/oauth/token',
      corpo: {
        client_id: this.configuracao.idCliente,
        client_secret: this.configuracao.segredoCliente,
        ...corpo,
      },
    });
  }

  private credenciaisDe(
    tokens: z.infer<typeof tokensSchema>,
  ): CredenciaisRenovadas {
    return {
      tokenAcesso: tokens.access_token,
      tokenRenovacao: tokens.refresh_token,
      expiraEm: new Date(
        this.relogio.agora().getTime() + tokens.expires_in * 1000,
      ),
    };
  }

  /** 401 e 403 com o token da loja (seção 11.14). */
  private recusarCredenciais({ status }: Resposta): void {
    if (status === 401 || status === 403) throw new CredenciaisRecusadas();
  }

  /** Corpo de sucesso no formato esperado; qualquer outra resposta é falha do provedor. */
  private ler<T extends z.ZodType>(
    esquema: T,
    { status, corpo }: Resposta,
  ): z.infer<T> {
    const dados = esquema.safeParse(corpo);
    if (status >= 300 || !dados.success) throw new ProvedorIndisponivel();
    return dados.data;
  }

  private dataDe(texto: string): Date {
    const data = new Date(texto);
    if (Number.isNaN(data.getTime())) throw new ProvedorIndisponivel();
    return data;
  }

  /** Tempo esgotado, erro de rede e 5xx viram ProvedorIndisponivel. */
  private async chamar(chamada: Chamada): Promise<Resposta> {
    let resposta: Resposta;
    try {
      resposta = await comTempoLimite(
        this.requisitar(chamada),
        this.tempoLimiteMs,
      );
    } catch {
      throw new ProvedorIndisponivel();
    }
    if (resposta.status >= 500) throw new ProvedorIndisponivel();
    return resposta;
  }

  private async requisitar({
    metodo,
    caminho,
    corpo,
    tokenAcesso,
    chaveIdempotencia,
  }: Chamada): Promise<Resposta> {
    const resposta = await fetch(this.configuracao.urlApi + caminho, {
      method: metodo,
      headers: cabecalhosDe(tokenAcesso, chaveIdempotencia),
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: resposta.status, corpo: lerJson(await resposta.text()) };
  }
}

function cabecalhosDe(
  tokenAcesso: string | undefined,
  chaveIdempotencia: string | undefined,
): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(tokenAcesso && { Authorization: `Bearer ${tokenAcesso}` }),
    ...(chaveIdempotencia && { 'X-Idempotency-Key': chaveIdempotencia }),
  };
}

/** Corpo que não é JSON vira `null` e cai na regra de resposta inesperada. */
function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}
