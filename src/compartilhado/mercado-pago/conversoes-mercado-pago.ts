import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

/*
 * Formatos do Mercado Pago comuns aos dois usos (RNF05): o PIX dos pedidos (etapa 3, seção 11.14) e
 * a assinatura do SaaS (etapa 6, seção 11.36).
 */

/** Centavos inteiros para reais em texto com duas casas, o formato da API de Orders ("19.99"). */
export function centavosParaReais(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

/** Reais em texto da API de Orders para centavos inteiros, arredondando para o centavo. */
export function reaisParaCentavos(reais: string): number {
  return Math.round(Number(reais) * 100);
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

/** O primeiro valor de um parâmetro que pode vir repetido (cabeçalho ou query). */
export function textoUnico(valor: unknown): string | undefined {
  const primeiro: unknown = Array.isArray(valor) ? valor[0] : valor;
  return typeof primeiro === 'string' ? primeiro : undefined;
}
