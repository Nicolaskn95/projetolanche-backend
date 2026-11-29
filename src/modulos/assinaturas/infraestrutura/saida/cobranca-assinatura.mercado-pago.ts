import { Logger } from '@nestjs/common';
import { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import {
  assinaturaMercadoPagoValida,
  reaisParaCentavos,
  resumoDoErro,
  textoUnico,
} from '../../../../compartilhado/mercado-pago/conversoes-mercado-pago';
import { comTempoLimite } from '../../../../compartilhado/tempo/com-tempo-limite';
import {
  CobrancaAssinaturaIndisponivel,
  type AssinaturaConsultada,
  type AssinaturaCriada,
  type CobrancaAssinatura,
  type CobrancaConsultada,
  type NotificacaoAssinaturaValidada,
  type NovaAssinaturaMensal,
  type RequisicaoNotificacaoAssinatura,
  type TipoNotificacaoAssinatura,
} from '../../aplicacao/portas/cobranca-assinatura.porta';
import {
  centavosParaValorAssinatura,
  converterStatusCobranca,
  converterStatusPreapproval,
  STATUS_PREAPPROVAL,
} from './conversoes-assinatura-mercado-pago';

/** Tempo máximo de cada chamada ao Mercado Pago (seção 11.36, como a 11.14). */
export const TEMPO_LIMITE_MERCADO_PAGO_MS = 10_000;

/** O que o adaptador lê da configuração: a conta do SaaS e a base da API (seção 9.2). */
export interface ContaAssinaturaMercadoPago {
  /** Base da API, sem barra no fim. */
  readonly urlApi: string;
  readonly tokenAcesso: string;
  readonly segredoWebhook: string;
}

/** Tópicos das notificações de assinatura sem plano associado (documentação de Webhooks). */
const TIPO_POR_TOPICO: ReadonlyMap<
  string | undefined,
  TipoNotificacaoAssinatura
> = new Map([
  ['subscription_preapproval', 'assinatura'],
  ['subscription_authorized_payment', 'cobranca'],
]);

const registro = new Logger('CobrancaAssinaturaMercadoPago');

interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
}

const identificadorSchema = z
  .union([z.string().min(1), z.number()])
  .transform(String);
const valorSchema = z
  .union([z.number(), z.string().regex(/^\d+(\.\d+)?$/)])
  .transform((valor) => reaisParaCentavos(String(valor)));
const dataSchema = z.iso
  .datetime({ offset: true })
  .transform((d) => new Date(d));

const criadaSchema = z.object({ id: z.string().min(1), init_point: z.url() });
const preapprovalSchema = z.object({
  status: z.enum(STATUS_PREAPPROVAL),
  next_payment_date: dataSchema.nullable().default(null),
  external_reference: identificadorSchema.nullable().default(null),
});
const cobrancaSchema = z.object({
  preapproval_id: identificadorSchema,
  transaction_amount: valorSchema,
  debit_date: dataSchema,
  payment: z.object({ status: z.string() }).nullish(),
});

/**
 * Mercado Pago como `CobrancaAssinatura` (seção 11.36; RF32, RNF05 (b), RNF08): assinatura sem plano
 * associado e com pagamento pendente (`POST /preapproval`, `status: pending`), que o lojista autoriza
 * na página do `init_point`. Usa a conta do SaaS e o `fetch` do Node, sem o SDK oficial.
 */
export class CobrancaAssinaturaMercadoPago implements CobrancaAssinatura {
  constructor(
    private readonly conta: ContaAssinaturaMercadoPago,
    private readonly tempoLimiteMs: number = TEMPO_LIMITE_MERCADO_PAGO_MS,
  ) {}

  async criarAssinatura(nova: NovaAssinaturaMensal): Promise<AssinaturaCriada> {
    const inicio = nova.inicioCobranca?.toISOString();
    const resposta = await this.chamar('POST', '/preapproval', {
      reason: nova.descricao,
      external_reference: nova.referencia,
      payer_email: nova.emailPagador,
      back_url: nova.urlRetorno,
      status: 'pending',
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: centavosParaValorAssinatura(nova.valorMensal),
        currency_id: 'BRL',
        ...(inicio && { start_date: inicio }),
      },
    });
    const criada = ler(criadaSchema, resposta);
    return { idExterno: criada.id, urlPagamento: criada.init_point };
  }

  async consultarAssinatura(idExterno: string): Promise<AssinaturaConsultada> {
    const lida = ler(
      preapprovalSchema,
      await this.chamar('GET', caminhoAssinatura(idExterno)),
    );
    return {
      situacao: converterStatusPreapproval(lida.status),
      proximaCobrancaEm: lida.next_payment_date,
      referencia: lida.external_reference,
    };
  }

  async consultarCobranca(idCobranca: string): Promise<CobrancaConsultada> {
    const lida = ler(
      cobrancaSchema,
      await this.chamar(
        'GET',
        `/authorized_payments/${encodeURIComponent(idCobranca)}`,
      ),
    );
    return {
      idAssinatura: lida.preapproval_id,
      situacao: converterStatusCobranca(lida.payment?.status),
      valor: lida.transaction_amount,
      cobradaEm: lida.debit_date,
    };
  }

  /** Recusado o cancelamento (ex.: já cancelada), relê: cancelada também é sucesso. */
  async cancelarAssinatura(idExterno: string): Promise<void> {
    const resposta = await this.chamar('PUT', caminhoAssinatura(idExterno), {
      status: 'cancelled',
    });
    if (resposta.status < 300) return;
    const { situacao } = await this.consultarAssinatura(idExterno);
    if (situacao !== 'cancelada') throw new CobrancaAssinaturaIndisponivel();
  }

  validarNotificacao({
    cabecalhos,
    consulta,
  }: RequisicaoNotificacaoAssinatura): NotificacaoAssinaturaValidada {
    const idDados = textoUnico(consulta['data.id']);
    const valida = assinaturaMercadoPagoValida({
      segredo: this.conta.segredoWebhook,
      assinatura: textoUnico(cabecalhos['x-signature']),
      idRequisicao: textoUnico(cabecalhos['x-request-id']),
      idDados,
    });
    if (!valida || idDados === undefined) return { tipo: 'invalida' };
    const tipo = TIPO_POR_TOPICO.get(textoUnico(consulta['type']));
    return tipo === undefined
      ? { tipo: 'ignorar' }
      : { tipo, idExterno: idDados };
  }

  /** Tempo esgotado, erro de rede e 5xx viram Indisponivel; 4xx vai para o log, sem o corpo inteiro. */
  private async chamar(
    metodo: 'GET' | 'POST' | 'PUT',
    caminho: string,
    corpo?: unknown,
  ): Promise<Resposta> {
    const resposta = await comTempoLimite(
      this.requisitar(metodo, caminho, corpo),
      this.tempoLimiteMs,
    ).catch(() => {
      throw new CobrancaAssinaturaIndisponivel();
    });
    if (resposta.status >= 400) {
      registro.warn(
        `Mercado Pago respondeu ${resposta.status} em ${metodo} ${caminhoSemId(caminho)}: ${resumoDoErro(resposta.corpo)}`,
      );
    }
    if (resposta.status >= 500) throw new CobrancaAssinaturaIndisponivel();
    return resposta;
  }

  private async requisitar(
    metodo: string,
    caminho: string,
    corpo: unknown,
  ): Promise<Resposta> {
    const resposta = await fetch(this.conta.urlApi + caminho, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.conta.tokenAcesso}`,
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: resposta.status, corpo: lerJson(await resposta.text()) };
  }
}

function caminhoAssinatura(idExterno: string): string {
  return `/preapproval/${encodeURIComponent(idExterno)}`;
}

/** Corpo de sucesso no formato esperado; qualquer outra resposta é falha do Mercado Pago. */
function ler<T extends z.ZodType>(
  esquema: T,
  { status, corpo }: Resposta,
): z.infer<T> {
  const dados = esquema.safeParse(corpo);
  if (status >= 300 || !dados.success) {
    throw new CobrancaAssinaturaIndisponivel();
  }
  return dados.data;
}

/** O caminho sem o identificador, para o log. */
function caminhoSemId(caminho: string): string {
  return caminho.replace(/^(\/[a-z_]+)\/.+$/, '$1/{id}');
}
