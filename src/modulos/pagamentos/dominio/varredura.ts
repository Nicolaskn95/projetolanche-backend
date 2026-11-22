/** Folga antes de a varredura tratar um PIX vencido como sem job: o job normal tem 1 minuto para rodar. */
export const FOLGA_DA_VARREDURA_MS = 60_000;

/**
 * Pagamento `pendente` com `expiraEm` antes deste instante já deveria ter sido expirado pelo job
 * agendado: a varredura o expira (seção 11.18).
 */
export function vencidoParaVarredura(instante: Date): Date {
  return new Date(instante.getTime() - FOLGA_DA_VARREDURA_MS);
}
