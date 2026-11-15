import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

/**
 * Ordem dos itens do cardápio (categorias da loja; na fatia B9, produtos da categoria).
 * A posição começa em 0; exclusões podem deixar lacunas, que a próxima reordenação fecha.
 */
export interface ItemOrdenado {
  readonly ordem: number;
}

/** Posição nova gravada pela reordenação. */
export interface PosicaoItem {
  readonly id: string;
  readonly ordem: number;
}

export const ordemInvalida = fabricaErro(
  'ORDEM_INVALIDA',
  'A lista não corresponde aos itens atuais. Atualize a página e tente de novo.',
);

/**
 * Reordenação com lista completa (ARQUITETURA-BACKEND.md, seção 2.3): `ids` precisa ter
 * exatamente os itens existentes, sem faltar nem sobrar, senão ORDEM_INVALIDA. O contrato já
 * recusa id repetido, então mesmo tamanho e todos conhecidos bastam. Devolve a ordem de 0 em diante.
 */
export function novaOrdem(
  existentes: readonly string[],
  ids: readonly string[],
): PosicaoItem[] {
  const conhecidos = new Set(existentes);
  if (
    ids.length !== conhecidos.size ||
    !ids.every((id) => conhecidos.has(id))
  ) {
    throw ordemInvalida();
  }
  return ids.map((id, ordem) => ({ id, ordem }));
}

/** Item novo entra no fim da lista: depois da maior ordem, ou em 0 na lista vazia. */
export function proximaOrdem(itens: readonly ItemOrdenado[]): number {
  return itens.reduce((maior, { ordem }) => Math.max(maior, ordem + 1), 0);
}

/** Cópia dos itens por ordem crescente. */
export function emOrdem<T extends ItemOrdenado>(itens: readonly T[]): T[] {
  return [...itens].sort((a, b) => a.ordem - b.ordem);
}
