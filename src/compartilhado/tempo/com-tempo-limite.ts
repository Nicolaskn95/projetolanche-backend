/** Espera curta por uma dependência (saúde, contador do limite), para nada ficar pendurado. */
export const TEMPO_LIMITE_CURTO_MS = 1000;

/**
 * Espera a promessa por no máximo `milissegundos`; depois disso rejeita.
 * O temporizador é sempre cancelado, para não segurar o processo aberto.
 */
export function comTempoLimite<T>(
  promessa: Promise<T>,
  milissegundos: number,
): Promise<T> {
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_resolver, rejeitar) => {
    temporizador = setTimeout(
      () =>
        rejeitar(new Error(`Tempo limite de ${milissegundos} ms esgotado.`)),
      milissegundos,
    );
  });
  return Promise.race([promessa, limite]).finally(() =>
    clearTimeout(temporizador),
  );
}
