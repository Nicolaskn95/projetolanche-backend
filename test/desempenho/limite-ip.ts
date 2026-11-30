export type ResultadoLimiteIp =
  'independentes' | 'dividem' | 'sem-limite-observado';

/** Limite de `rotaCriarPedido` por IP (seção 12.1): 10 por minuto. */
export const MAXIMO_POR_JANELA = 10;

/**
 * Antes da carga (seção 11.49): esgota o limite com um X-Forwarded-For e confere que outro valor nao e limitado
 * junto. `enviar` manda uma criacao de pedido que nao cria nada (loja inexistente) e devolve o status HTTP.
 */
export async function conferirLimitePorIp(
  enviar: (xForwardedFor: string) => Promise<number>,
  ipA: string,
  ipB: string,
): Promise<ResultadoLimiteIp> {
  let ultimo = 0;
  for (let i = 0; i <= MAXIMO_POR_JANELA; i += 1) ultimo = await enviar(ipA);
  if (ultimo !== 429) return 'sem-limite-observado';
  return (await enviar(ipB)) === 429 ? 'dividem' : 'independentes';
}
