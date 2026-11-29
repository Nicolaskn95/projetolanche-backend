/**
 * Filtro MongoDB das varreduras em ordem crescente de `campo`: os documentos depois de `depoisDe`.
 * Sem posição, a primeira página: nenhum filtro.
 */
export function filtroMaiorQue(
  campo: string,
  depoisDe: string | null,
): Record<string, { $gt: string }> {
  return depoisDe === null ? {} : { [campo]: { $gt: depoisDe } };
}
