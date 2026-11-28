import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

/**
 * Cupom de desconto da loja (ARQUITETURA-BANCO.md, seção 4.12; RF27 e seção 5.5). Só `valor_fixo`:
 * o `percentual` é PENDENTE DA DÚVIDA E5-1.
 */
export interface Cupom {
  readonly id: string;
  /** Sempre normalizado: maiúsculas e sem espaços nas pontas. */
  readonly codigo: string;
  readonly desconto: { readonly tipo: 'valor_fixo'; readonly valor: number };
  /** Data civil `AAAA-MM-DD` ou `null` (sem validade). */
  readonly validoAte: string | null;
  readonly subtotalMinimo: number;
  readonly limiteUsos: number | null;
  readonly umUsoPorCliente: boolean;
  readonly usosRealizados: number;
  readonly ativo: boolean;
}

/** O que o lojista informa ao criar ou editar um cupom (RF27). */
export type DadosCupom = Omit<Cupom, 'id' | 'usosRealizados' | 'ativo'>;

/** Código do cupom como se grava e se compara: sem diferenciar maiúsculas (seção 5.5). */
export function normalizarCodigoCupom(codigo: string): string {
  return codigo.trim().toUpperCase();
}

/** Cupom inexistente e cupom de outra loja respondem igual (RNF08, RNF14). */
export const cupomNaoEncontrado = fabricaErro(
  'CUPOM_NAO_ENCONTRADO',
  'Cupom não encontrado.',
);

/** Seção 5.5: o código é único por loja, sem diferenciar maiúsculas. */
export const cupomCodigoDuplicado = fabricaErroDeCampo(
  'CUPOM_CODIGO_DUPLICADO',
  'Já existe um cupom com este código.',
  'codigo',
  'Já existe um cupom com este código.',
);
