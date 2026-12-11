import { z } from 'zod';

import { vencimentoNoProvedor } from '../../dominio/cobranca';

import type { ConfiguracaoMercadoPago } from '../../../../compartilhado/configuracao/configuracao';
import { lerJson } from '../../../../compartilhado/http/ler-json';
import {
  CodigoRecusado,
  EstornoRecusado,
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
  codigosDoErro,
  reaisParaCentavos,
  resumoDoErro,
  textoUnico,
} from '../../../../compartilhado/mercado-pago/conversoes-mercado-pago';
import {
  ProvedorPixHttp,
  type ChamadaHttp,
  type Resposta,
} from './provedor-pix-http';
import {
  converterStatusOrder,
  duracaoEmMinutos,
} from './conversoes-mercado-pago';

/** Código da API de Orders para "order já estornada" (referência de estorno de order). */
const CODIGO_JA_ESTORNADO = 'order_already_refunded';

interface Chamada extends ChamadaHttp {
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
const valorSchema = z.string().regex(/^\d+(\.\d+)?$/);
const cobrancaSchema = z.object({
  id: z.string().min(1),
  transactions: z.object({
    payments: z
      .array(
        z.object({
          payment_method: z.object({ qr_code: z.string().min(1) }),
        }),
      )
      .min(1),
  }),
});
const pagamentoSchema = z.object({
  status: z.string(),
  status_detail: z.string().optional(),
  total_amount: valorSchema,
});
const transacaoSchema = z.object({
  transactions: z.object({
    payments: z.array(z.object({ id: z.string().min(1) })).min(1),
  }),
});

function respostaJaEstornado(corpo: unknown): boolean {
  return codigosDoErro(corpo).includes(CODIGO_JA_ESTORNADO);
}

/**
 * Mercado Pago como provedor PIX (seção 11.14; RF29, RNF05, RNF08). Único lugar que conhece URL,
 * cabeçalho, campo e status do Mercado Pago (requisito novo do dono, seção 12.5). Usa o `fetch`
 * do Node, sem o SDK oficial.
 */
export class ProvedorPixMercadoPago
  extends ProvedorPixHttp<ConfiguracaoMercadoPago, Chamada>
  implements ProvedorPix
{
  readonly nome = 'mercado_pago';
  /** O CPF do pagador não vai ao Mercado Pago (seção 12.1, RNF09). */
  readonly exigeCpfPagador = false;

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
    return this.renovada(resposta, tokensSchema);
  }

  async criarCobranca(
    tokenAcesso: string,
    cobranca: NovaCobranca,
  ): Promise<Cobranca> {
    const agora = this.relogio.agora().getTime();
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: '/v1/orders',
      tokenAcesso,
      chaveIdempotencia: cobranca.chaveIdempotencia,
      corpo: {
        type: 'online',
        processing_mode: 'automatic',
        external_reference: cobranca.referencia,
        total_amount: centavosParaReais(cobranca.valor),
        description: cobranca.descricao,
        payer: this.pagador(),
        transactions: {
          payments: [
            {
              amount: centavosParaReais(cobranca.valor),
              payment_method: { id: 'pix', type: 'bank_transfer' },
              expiration_time: duracaoEmMinutos(
                agora,
                vencimentoNoProvedor(cobranca.expiraEm).getTime(),
              ),
            },
          ],
        },
      },
    });
    this.recusarCredenciais(resposta);
    const dados = this.ler(cobrancaSchema, resposta);
    return {
      idExterno: dados.id,
      copiaECola: dados.transactions.payments[0].payment_method.qr_code,
    };
  }

  async consultarPagamento(
    tokenAcesso: string,
    idExterno: string,
  ): Promise<PagamentoConsultado> {
    const resposta = await this.chamar({
      metodo: 'GET',
      caminho: `/v1/orders/${encodeURIComponent(idExterno)}`,
      tokenAcesso,
    });
    this.recusarCredenciais(resposta);
    const dados = this.ler(pagamentoSchema, resposta);
    return {
      situacao: converterStatusOrder(dados.status, dados.status_detail),
      valor: reaisParaCentavos(dados.total_amount),
    };
  }

  async estornar(
    tokenAcesso: string,
    idExterno: string,
    chaveIdempotencia: string,
  ): Promise<void> {
    const idOrder = encodeURIComponent(idExterno);
    const consulta = await this.chamar({
      metodo: 'GET',
      caminho: `/v1/orders/${idOrder}`,
      tokenAcesso,
    });
    this.recusarCredenciais(consulta);
    const { transactions } = this.ler(transacaoSchema, consulta);
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: `/v1/orders/${idOrder}/refund`,
      tokenAcesso,
      chaveIdempotencia,
      corpo: {
        transactions: transactions.payments.map(({ id }) => ({ id })),
      },
    });
    this.recusarCredenciais(resposta);
    if (resposta.status < 300 || respostaJaEstornado(resposta.corpo)) return;
    throw new EstornoRecusado();
  }

  validarNotificacao(
    requisicao: RequisicaoNotificacao,
  ): Promise<NotificacaoValidada> {
    return Promise.resolve(this.validarAssinatura(requisicao));
  }

  private validarAssinatura({
    cabecalhos,
    consulta,
  }: RequisicaoNotificacao): NotificacaoValidada {
    const idDados = textoUnico(consulta['data.id']);
    // Aviso IPN legado (`?id=...&topic=...`): sem `data.id` nem corpo útil, só se confirma.
    if (idDados === undefined && textoUnico(consulta['topic']) !== undefined)
      return { tipo: 'ignorar' };
    const valida = assinaturaMercadoPagoValida({
      segredo: this.configuracao.segredoWebhook,
      assinatura: textoUnico(cabecalhos['x-signature']),
      idRequisicao: textoUnico(cabecalhos['x-request-id']),
      idDados,
    });
    if (!valida || idDados === undefined) return { tipo: 'invalida' };
    if (textoUnico(consulta['type']) !== 'order') return { tipo: 'ignorar' };
    return { tipo: 'pagamento', idExterno: idDados };
  }

  private pagador(): { email: string; first_name?: string } {
    const { emailPagador, nomePagador } = this.configuracao;
    return nomePagador === null
      ? { email: emailPagador }
      : { email: emailPagador, first_name: nomePagador };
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

  protected avisoDeErro(resposta: Resposta, chamada: Chamada): string {
    return `Mercado Pago respondeu ${resposta.status} em ${chamada.metodo} ${caminhoSemId(chamada.caminho)}: ${resumoDoErro(resposta.corpo)}`;
  }

  protected async requisitar({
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

/** O caminho sem o identificador (que não é segredo, mas não precisa ir para o log). */
function caminhoSemId(caminho: string): string {
  return caminho.replace(/^(\/v1\/orders)\/[^/]+/, '$1/{id}');
}
