const HORAS_ANTECEDENCIA_RENOVACAO = 24;
const MS_POR_HORA = 3_600_000;

/**
 * O token de acesso é renovado quando vence em menos de 24 horas, ou já venceu (seção 11.15,
 * suposição). Exatamente 24 horas ainda não renova.
 */
export function precisaRenovar(expiraEm: Date, agora: Date): boolean {
  return (
    expiraEm.getTime() - agora.getTime() <
    HORAS_ANTECEDENCIA_RENOVACAO * MS_POR_HORA
  );
}
