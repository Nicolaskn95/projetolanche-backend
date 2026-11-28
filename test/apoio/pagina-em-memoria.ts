import type { PosicaoCursor } from '../../src/compartilhado/paginacao/cursor';

/**
 * Como a consulta do MongoDB: a data decrescente e o `_id` decrescente, só o que vem depois da posição,
 * até o limite. A posição `null` é a primeira página.
 */
export function paginaEmMemoria<T extends { readonly id: string }>(
  itens: readonly T[],
  dataDe: (item: T) => Date,
  depoisDe: PosicaoCursor | null,
  limite: number,
): T[] {
  const vemDepois = (item: T) =>
    depoisDe === null ||
    dataDe(item) < depoisDe.data ||
    (dataDe(item).getTime() === depoisDe.data.getTime() &&
      item.id < depoisDe.id);
  const maisNovoPrimeiro = (a: T, b: T) =>
    dataDe(b).getTime() - dataDe(a).getTime() || (a.id < b.id ? 1 : -1);
  return itens.filter(vemDepois).sort(maisNovoPrimeiro).slice(0, limite);
}
