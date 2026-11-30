export interface ResumoTempos {
  quantidade: number;
  p50: number | null;
  p95: number | null;
  maximo: number | null;
}

function percentil(ordenadas: number[], p: number): number {
  const posto = Math.ceil((p / 100) * ordenadas.length);
  return ordenadas[Math.max(posto, 1) - 1];
}

/** p50, p95 e maximo (mesma unidade das amostras), pelo metodo do posto mais proximo. */
export function resumir(amostras: number[]): ResumoTempos {
  if (amostras.length === 0)
    return { quantidade: 0, p50: null, p95: null, maximo: null };
  const ordenadas = [...amostras].sort((a, b) => a - b);
  return {
    quantidade: ordenadas.length,
    p50: percentil(ordenadas, 50),
    p95: percentil(ordenadas, 95),
    maximo: ordenadas[ordenadas.length - 1],
  };
}

/** Instantes (ms desde o inicio) dos disparos: ritmo fixo por minuto, em intervalos iguais. */
export function instantesDeDisparo(
  porMinuto: number,
  minutos: number,
): number[] {
  const intervalo = 60_000 / porMinuto;
  return Array.from({ length: porMinuto * minutos }, (_, i) =>
    Math.round(i * intervalo),
  );
}
