import type { PosicaoCursor } from './cursor';

/**
 * Filtro MongoDB dos itens que vêm depois da posição, na ordem decrescente de `campo` e de `_id`
 * (o índice da lista tem os dois decrescentes). Sem posição, a primeira página: nenhum filtro.
 */
export function filtroDepoisDe(
  campo: string,
  depoisDe: PosicaoCursor | null,
): { $or?: object[] } {
  return depoisDe === null
    ? {}
    : {
        $or: [
          { [campo]: { $lt: depoisDe.data } },
          { [campo]: depoisDe.data, _id: { $lt: depoisDe.id } },
        ],
      };
}
