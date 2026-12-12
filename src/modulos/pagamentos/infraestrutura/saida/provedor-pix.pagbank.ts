import { z } from 'zod';

import type { ConfiguracaoPagBank } from '../../../../compartilhado/configuracao/configuracao';
import { lerJson } from '../../../../compartilhado/http/ler-json';
import {
  CodigoRecusado,
  EstornoRecusado,
  type Cobranca,
  type NovaCobranca,
  type CredenciaisProvedor,
  type CredenciaisRenovadas,
  type NotificacaoValidada,
  type PagamentoConsultado,
  type ProvedorPix,
  type RequisicaoNotificacao,
} from '../../aplicacao/portas/provedor-pix.porta';
import { vencimentoNoProvedor } from '../../dominio/cobranca';
import {
  converterSituacaoPagBank,
  idPedidoDaNotificacao,
} from './conversoes-pagbank';
import {
  ProvedorPixHttp,
  type ChamadaHttp,
  type Resposta,
} from './provedor-pix-http';

/** Escopos pedidos no Connect (S5-4): `accounts.read` não, o `account_id` vem no token. */
const ESCOPOS = 'payments.read payments.create payments.refund';

interface Chamada extends ChamadaHttp {
  readonly corpo?: unknown;
  readonly tokenAcesso?: string;
  /** Só as chamadas de token levam as credenciais da aplicação. */
  readonly comCredenciaisDaAplicacao?: boolean;
}

/**
 * `expires_in` em segundos (S5-13): a documentação não diz a unidade, o OAuth 2.0 (RFC 6749, 5.1) a
 * define assim. Chega como número ou texto numérico.
 */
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
const cobrancaSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  amount: z.object({
    value: valorSchema,
    summary: z
      .object({
        paid: valorSchema.optional(),
        refunded: valorSchema.default(0),
      })
      .default({ refunded: 0 }),
  }),
  payment_method: z.object({ type: z.string() }).optional(),
});
type CobrancaLida = z.infer<typeof cobrancaSchema>;

/**
 * A cobrança PIX do pedido, o que foi pago e devolvido em centavos (S5-14): a de `payment_method.type`
 * `PIX` ou a única. `null`: o pedido ainda não tem cobrança (PIX não pago).
 */
const pedidoSchema = z
  .object({ charges: z.array(cobrancaSchema).nullish() })
  .transform(({ charges }) => {
    const lista = charges ?? [];
    const pix =
      lista.find((c) => c.payment_method?.type === 'PIX') ??
      (lista.length === 1 ? lista[0] : undefined);
    return pix === undefined ? null : cobrancaLida(pix);
  });

function cobrancaLida({ id, status, amount }: CobrancaLida) {
  return {
    id,
    status,
    pago: amount.summary.paid || amount.value,
    estornado: amount.summary.refunded,
  };
}

/** O pedido criado com QR Code: o id do pedido e o Copia e Cola (`qr_codes[0].text`). */
const pedidoCriadoSchema = z.object({
  id: z.string().min(1),
  qr_codes: z.array(z.object({ text: z.string().min(1) })).min(1),
});

/**
 * PagBank como provedor PIX (RF29, RNF05, RNF08). Único lugar que conhece URL, cabeçalho, campo e
 * status do PagBank. Usa o `fetch` do Node, sem SDK.
 *
 * `customer.name` leva o nome digitado no checkout (R5-8), só no corpo: nunca em log nem erro. A
 * notificação não tem assinatura (R5-6): o id só aponta a reconsulta feita pelo job.
 */
export class ProvedorPixPagBank
  extends ProvedorPixHttp<ConfiguracaoPagBank, Chamada>
  implements ProvedorPix
{
  readonly nome = 'pagbank';
  /** `POST /orders` exige `customer.tax_id` (R5-5). */
  readonly exigeCpfPagador = true;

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
    return this.renovada(resposta, tokensSchema);
  }

  /**
   * `POST /orders` com `qr_codes[]` (pedido PIX; `charges[]` é de cartão e boleto). O CPF só vai no
   * corpo da requisição: nunca em log, erro ou chave de idempotência (S5-11). A documentação não traz
   * cabeçalho de idempotência: a repetição é contida pelo `reference_id` e pela chave do pedido.
   */
  async criarCobranca(
    tokenAcesso: string,
    cobranca: NovaCobranca,
  ): Promise<Cobranca> {
    if (cobranca.cpfPagador === null) {
      throw new Error('PagBank: o CPF do pagador é obrigatório na cobrança.');
    }
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: '/orders',
      tokenAcesso,
      corpo: this.pedido(cobranca, cobranca.cpfPagador),
    });
    this.recusarCredenciais(resposta);
    const criado = this.ler(pedidoCriadoSchema, resposta);
    return { idExterno: criado.id, copiaECola: criado.qr_codes[0].text };
  }

  async consultarPagamento(
    tokenAcesso: string,
    idExterno: string,
  ): Promise<PagamentoConsultado> {
    const cobranca = await this.consultarCobranca(tokenAcesso, idExterno);
    if (cobranca === null) return { situacao: 'pendente', valor: 0 };
    return {
      situacao: converterSituacaoPagBank(cobranca.status, cobranca.estornado),
      valor: cobranca.pago,
    };
  }

  async estornar(tokenAcesso: string, idExterno: string): Promise<void> {
    const cobranca = await this.consultarCobranca(tokenAcesso, idExterno);
    // Sem cobrança paga não há o que devolver (não chama o cancel).
    if (cobranca === null) throw new EstornoRecusado();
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

  /**
   * Sem assinatura nem chave pública (R5-6, S5-15): o corpo só diz qual pedido reconsultar; quem
   * confirma é a API oficial. O cabeçalho `x-payload-signature` não é lido.
   */
  validarNotificacao({
    corpoBruto,
  }: RequisicaoNotificacao): Promise<NotificacaoValidada> {
    const idExterno = idPedidoDaNotificacao(corpoBruto);
    return Promise.resolve(
      idExterno === undefined
        ? { tipo: 'ignorar' }
        : { tipo: 'reconsultar', idExterno },
    );
  }

  private pedido(
    { referencia, descricao, valor, expiraEm, nomePagador }: NovaCobranca,
    cpf: string,
  ) {
    return {
      reference_id: referencia,
      customer: {
        name: nomePagador,
        tax_id: cpf,
        email: this.configuracao.emailPagador,
      },
      items: [{ name: descricao, quantity: 1, unit_amount: valor }],
      qr_codes: [
        {
          amount: { value: valor },
          expiration_date: emBrasilia(vencimentoNoProvedor(expiraEm)),
        },
      ],
      notification_urls: [this.configuracao.urlNotificacao],
    };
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

  protected avisoDeErro(resposta: Resposta, chamada: Chamada): string {
    return `PagBank respondeu ${resposta.status} em ${chamada.metodo} ${caminhoSemId(chamada.caminho)}${motivosDoErro(resposta.corpo)}`;
  }

  protected async requisitar({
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
          Authorization: `Bearer ${this.configuracao.tokenPlataforma}`,
          X_CLIENT_ID: this.configuracao.idCliente,
          X_CLIENT_SECRET: this.configuracao.segredoCliente,
        }),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: resposta.status, corpo: lerJson(await resposta.text()) };
  }
}

const motivoSchema = z.object({
  code: z.union([z.string(), z.number()]),
  parameter_name: z.string().optional(),
});
const errosSchema = z.object({ error_messages: z.array(z.unknown()) });

/**
 * Só `code` e `parameter_name` de `error_messages`, para o log do 4xx: `description` pode ecoar dado
 * do cliente e fica de fora (RNF09).
 */
function motivosDoErro(corpo: unknown): string {
  const erros = errosSchema.safeParse(corpo);
  if (!erros.success) return '';
  const motivos = erros.data.error_messages.flatMap((m) => {
    const motivo = motivoSchema.safeParse(m);
    return motivo.success
      ? [{ code: motivo.data.code, parameter_name: motivo.data.parameter_name }]
      : [];
  });
  return motivos.length === 0 ? '' : ` ${JSON.stringify(motivos)}`;
}

/** O caminho sem identificadores, para o log. */
function caminhoSemId(caminho: string): string {
  return caminho.replace(/^(\/(?:orders|charges))\/[^/]+/, '$1/{id}');
}

/** ISO 8601 no fuso de Brasília (UTC-3, sem horário de verão), como o exemplo da documentação. */
function emBrasilia(instante: Date): string {
  const local = new Date(instante.getTime() - 3 * 60 * 60 * 1000);
  return `${local.toISOString().slice(0, 19)}-03:00`;
}
