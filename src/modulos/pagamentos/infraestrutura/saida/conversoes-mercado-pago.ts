import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import type { SituacaoNoProvedor } from '../../aplicacao/portas/provedor-pix.porta';

/** Centavos inteiros para reais em texto com duas casas, o formato da API de Orders ("19.99"). */
export function centavosParaReais(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

/** Reais em texto da API de Orders para centavos inteiros, arredondando para o centavo. */
export function reaisParaCentavos(reais: string): number {
  return Math.round(Number(reais) * 100);
}

/** Duração ISO 8601 em minutos inteiros (`expiration_time`), arredondando para cima. */
export function duracaoEmMinutos(deMs: number, ateMs: number): string {
  return `PT${Math.ceil((ateMs - deMs) / 60_000)}M`;
}

/**
 * Status da order no Mercado Pago para a situação da porta. Só o que a documentação confirma:
 * `action_required` (aguardando o PIX), `processed`/`accredited` (pago) e `refunded` (estornado).
 */
export function converterStatusOrder(
  status: string,
  detalhe: string | undefined,
): SituacaoNoProvedor {
  if (status === 'action_required') return 'pendente';
  if (status === 'refunded') return 'estornado';
  if (status === 'processed' && detalhe === 'accredited') return 'aprovado';
  return 'outra';
}

/** Códigos e mensagens de um corpo de erro do Mercado Pago, para o log (sem o corpo inteiro). */
export function resumoDoErro(corpo: unknown): string {
  const itens = erroSchema.safeParse(corpo);
  if (!itens.success) return '';
  const { cause = [], errors = [], message } = itens.data;
  const partes = [...cause, ...errors].map(
    ({ code, description, message: texto }) =>
      `${String(code ?? '')} ${description ?? texto ?? ''}`.trim(),
  );
  return [message, ...partes].filter(Boolean).join(' | ');
}

/** Códigos de um corpo de erro (`cause[].code` ou `errors[].code`). */
export function codigosDoErro(corpo: unknown): string[] {
  const itens = erroSchema.safeParse(corpo);
  if (!itens.success) return [];
  const { cause = [], errors = [] } = itens.data;
  return [...cause, ...errors].flatMap(({ code }) =>
    code === undefined ? [] : [String(code)],
  );
}

const itemErroSchema = z.object({
  code: z.union([z.number(), z.string()]).optional(),
  description: z.string().optional(),
  message: z.string().optional(),
});
const erroSchema = z.object({
  message: z.string().optional(),
  cause: z.array(itemErroSchema).optional(),
  errors: z.array(itemErroSchema).optional(),
});

export interface DadosAssinatura {
  readonly segredo: string;
  /** Cabeçalho `x-signature`: `ts=<instante>,v1=<hmac em hexadecimal>`. */
  readonly assinatura: string | undefined;
  readonly idRequisicao: string | undefined;
  /** `data.id` da query string. */
  readonly idDados: string | undefined;
}

/** Valor de uma chave `chave=valor` do cabeçalho `x-signature`, ou `undefined`. */
function parteDaAssinatura(
  assinatura: string,
  chave: string,
): string | undefined {
  for (const parte of assinatura.split(',')) {
    const [nome, ...resto] = parte.split('=');
    if (nome.trim() === chave) return resto.join('=').trim();
  }
  return undefined;
}

/**
 * Confere a assinatura de uma notificação (RNF08): HMAC-SHA256 em hexadecimal do manifesto
 * `id:<data.id em minúsculas>;request-id:<x-request-id>;ts:<ts>;` com o segredo da aplicação,
 * comparado com o `v1` do cabeçalho em tempo constante. Qualquer peça ausente: inválida.
 */
export function assinaturaMercadoPagoValida({
  segredo,
  assinatura,
  idRequisicao,
  idDados,
}: DadosAssinatura): boolean {
  if (!assinatura || !idRequisicao || !idDados) return false;
  const ts = parteDaAssinatura(assinatura, 'ts');
  const v1 = parteDaAssinatura(assinatura, 'v1');
  if (!ts || !v1) return false;
  const manifesto = `id:${idDados.toLowerCase()};request-id:${idRequisicao};ts:${ts};`;
  const esperada = createHmac('sha256', segredo).update(manifesto).digest();
  const recebida = Buffer.from(v1, 'hex');
  return (
    recebida.length === esperada.length && timingSafeEqual(recebida, esperada)
  );
}
