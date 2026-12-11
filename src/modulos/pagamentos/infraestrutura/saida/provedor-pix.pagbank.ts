import { Logger } from '@nestjs/common';
import { z } from 'zod';

import type { ConfiguracaoPagBank } from '../../../../compartilhado/configuracao/configuracao';
import { lerJson } from '../../../../compartilhado/http/ler-json';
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
  type PagamentoConsultado,
  type ProvedorPix,
} from '../../aplicacao/portas/provedor-pix.porta';
import { converterSituacaoPagBank } from './conversoes-pagbank';
import { TEMPO_LIMITE_PROVEDOR_MS } from './provedor-pix.mercado-pago';

/** Escopos pedidos no Connect (S5-4): `accounts.read` não, o `account_id` vem no token. */
const ESCOPOS = 'payments.read payments.create payments.refund';

const MOTIVO_CRIAR_COBRANCA =
  'criar cobrança depende da decisão sobre o CPF do comprador (customer.tax_id).';

const registro = new Logger('ProvedorPixPagBank');

interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
}

interface Chamada {
  readonly metodo: 'GET' | 'POST';
  readonly caminho: string;
  readonly corpo?: unknown;
  readonly tokenAcesso?: string;
  /** Só as chamadas de token levam as credenciais da aplicação. */
  readonly comCredenciaisDaAplicacao?: boolean;
}

/** `expires_in` chega como número ou texto numérico (a documentação o mostra como texto). */
const segundosSchema = z.coerce.number().positive();
const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: segundosSchema,
});
const tokensComContaSchema = tokensSchema.extend({
  account_id: z.string().min(1),
});
const valorSchema = z.number().int().nonnegative();
/** O pedido com a cobrança (a única) e o que foi pago e devolvido, em centavos. */
const pedidoSchema = z
  .object({
    charges: z
      .array(
        z.object({
          id: z.string().min(1),
          status: z.string(),
          amount: z.object({
            value: valorSchema,
            summary: z
              .object({
                paid: valorSchema.optional(),
                refunded: valorSchema.optional(),
              })
              .optional(),
          }),
        }),
      )
      .min(1),
  })
  .transform(({ charges: [{ id, status, amount }] }) => ({
    id,
    status,
    pago: amount.summary?.paid || amount.value,
    estornado: amount.summary?.refunded ?? 0,
  }));

/**
 * PagBank como provedor PIX (RF29, RNF05, RNF08). Único lugar que conhece URL, cabeçalho, campo e
 * status do PagBank. Usa o `fetch` do Node, sem SDK.
 *
 * Pendentes (fatia B80 parada, ver relatório): `criarCobranca`, porque `POST /orders` exige o CPF
 * do comprador (`customer.tax_id`), e `validarNotificacao` (recusa tudo), porque `GET /public-keys`
 * exige um token que não existe nas variáveis.
 */
export class ProvedorPixPagBank implements ProvedorPix {
  readonly nome = 'pagbank';

  constructor(
    private readonly configuracao: ConfiguracaoPagBank,
    private readonly relogio: Relogio,
    private readonly tempoLimiteMs: number = TEMPO_LIMITE_PROVEDOR_MS,
  ) {}

  montarUrlAutorizacao(estado: string, urlRetorno: string): string {
    const consulta = new URLSearchParams({
      response_type: 'code',
      client_id: this.configuracao.idCliente,
      redirect_uri: urlRetorno,
      scope: ESCOPOS,
      state: estado,
    });
    return `${this.configuracao.urlAutorizacao}?${consulta.toString()}`;
  }

  async trocarCodigo(
    codigo: string,
    urlRetorno: string,
  ): Promise<CredenciaisProvedor> {
    const resposta = await this.chamarToken('/oauth2/token', {
      grant_type: 'authorization_code',
      code: codigo,
      redirect_uri: urlRetorno,
    });
    if (resposta.status >= 400) throw new CodigoRecusado();
    const tokens = this.ler(tokensComContaSchema, resposta);
    return { idConta: tokens.account_id, ...this.credenciaisDe(tokens) };
  }

  async renovarCredenciais(
    tokenRenovacao: string,
  ): Promise<CredenciaisRenovadas> {
    const resposta = await this.chamarToken('/oauth2/refresh', {
      grant_type: 'refresh_token',
      refresh_token: tokenRenovacao,
    });
    if (resposta.status >= 400) throw new CredenciaisRecusadas();
    return this.credenciaisDe(this.ler(tokensSchema, resposta));
  }

  criarCobranca(): Promise<Cobranca> {
    return dependeDeDecisao(MOTIVO_CRIAR_COBRANCA);
  }

  async consultarPagamento(
    tokenAcesso: string,
    idExterno: string,
  ): Promise<PagamentoConsultado> {
    const cobranca = await this.consultarCobranca(tokenAcesso, idExterno);
    return {
      situacao: converterSituacaoPagBank(cobranca.status, cobranca.estornado),
      valor: cobranca.pago,
    };
  }

  async estornar(tokenAcesso: string, idExterno: string): Promise<void> {
    const cobranca = await this.consultarCobranca(tokenAcesso, idExterno);
    const restante = cobranca.pago - cobranca.estornado;
    if (restante <= 0) return;
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: `/charges/${encodeURIComponent(cobranca.id)}/cancel`,
      tokenAcesso,
      corpo: { amount: { value: restante } },
    });
    this.recusarCredenciais(resposta);
    if (resposta.status >= 300) throw new EstornoRecusado();
  }

  validarNotificacao(): Promise<NotificacaoValidada> {
    // Sem a chave pública não há como conferir a assinatura: recusa toda notificação (RNF08).
    return Promise.resolve({ tipo: 'invalida' });
  }

  private async consultarCobranca(tokenAcesso: string, idExterno: string) {
    const resposta = await this.chamar({
      metodo: 'GET',
      caminho: `/orders/${encodeURIComponent(idExterno)}`,
      tokenAcesso,
    });
    this.recusarCredenciais(resposta);
    return this.ler(pedidoSchema, resposta);
  }

  private chamarToken(
    caminho: string,
    corpo: Record<string, string>,
  ): Promise<Resposta> {
    return this.chamar({
      metodo: 'POST',
      caminho,
      corpo,
      comCredenciaisDaAplicacao: true,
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

  /** Só o 401 é token da loja recusado; o 403 não revoga a conexão. */
  private recusarCredenciais({ status }: Resposta): void {
    if (status === 401) throw new CredenciaisRecusadas();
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
    if (resposta.status >= 400) {
      registro.warn(
        `PagBank respondeu ${resposta.status} em ${chamada.metodo} ${caminhoSemId(chamada.caminho)}`,
      );
    }
    if (resposta.status >= 500) throw new ProvedorIndisponivel();
    return resposta;
  }

  private async requisitar({
    metodo,
    caminho,
    corpo,
    tokenAcesso,
    comCredenciaisDaAplicacao,
  }: Chamada): Promise<Resposta> {
    const resposta = await fetch(this.configuracao.urlApi + caminho, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        ...(tokenAcesso && { Authorization: `Bearer ${tokenAcesso}` }),
        ...(comCredenciaisDaAplicacao && {
          X_CLIENT_ID: this.configuracao.idCliente,
          X_CLIENT_SECRET: this.configuracao.segredoCliente,
        }),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: resposta.status, corpo: lerJson(await resposta.text()) };
  }
}

/** O caminho sem identificadores, para o log. */
function caminhoSemId(caminho: string): string {
  return caminho.replace(/^(\/(?:orders|charges))\/[^/]+/, '$1/{id}');
}

/** Parte da fatia B80 parada à espera do arquiteto: recusa em vez de inventar um dado. */
function dependeDeDecisao(motivo: string): Promise<never> {
  return Promise.reject(new Error(`PagBank: ${motivo}`));
}
