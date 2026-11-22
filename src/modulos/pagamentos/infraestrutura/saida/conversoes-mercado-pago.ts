import { createHmac, timingSafeEqual } from 'node:crypto';

import type { SituacaoNoProvedor } from '../../aplicacao/portas/provedor-pix.porta';

/** Centavos inteiros para reais com duas casas, o formato do Mercado Pago. */
export function centavosParaReais(centavos: number): number {
  return centavos / 100;
}

/** Reais do Mercado Pago para centavos inteiros, arredondando para o centavo. */
export function reaisParaCentavos(reais: number): number {
  return Math.round(reais * 100);
}

/** Status do pagamento no Mercado Pago para a situação da porta (seção 11.14). */
export function converterStatusPagamento(status: string): SituacaoNoProvedor {
  switch (status) {
    case 'approved':
      return 'aprovado';
    case 'pending':
    case 'in_process':
      return 'pendente';
    case 'refunded':
      return 'estornado';
    default:
      return 'outra';
  }
}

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
