/** Número com milhar em ponto e duas casas decimais em vírgula. */
const NUMERO_EM_REAIS = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Centavos em reais para as mensagens ao cliente: "R$ 1.234,56" (ARQUITETURA-BACKEND.md, seção 2.6).
 * O símbolo vai com espaço comum, para a mensagem ser a mesma em qualquer ambiente.
 */
export function formatarReais(centavos: number): string {
  return `R$ ${NUMERO_EM_REAIS.format(centavos / 100)}`;
}
