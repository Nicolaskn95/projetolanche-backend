/** Leitura do `INFO` do Redis do ambiente medido (pendencia da B61: o Redis gratis tem 30 conexoes). */
export interface InfoRedis {
  conexoes: number;
  conexoesRecusadas: number;
  memoriaUsadaBytes: number;
  memoriaPicoBytes: number;
  /** `null` = sem limite configurado. */
  memoriaMaximaBytes: number | null;
}

function campo(texto: string, nome: string): number {
  const achado = new RegExp(`^${nome}:(\\d+)\\s*$`, 'm').exec(texto);
  if (achado === null) throw new Error(`INFO do Redis sem o campo ${nome}`);
  return Number(achado[1]);
}

export function lerInfoRedis(texto: string): InfoRedis {
  const maxima = campo(texto, 'maxmemory');
  return {
    conexoes: campo(texto, 'connected_clients'),
    conexoesRecusadas: campo(texto, 'rejected_connections'),
    memoriaUsadaBytes: campo(texto, 'used_memory'),
    memoriaPicoBytes: campo(texto, 'used_memory_peak'),
    memoriaMaximaBytes: maxima === 0 ? null : maxima,
  };
}

export function avaliarConexoes(conexoes: number, limite: number): string {
  const base = `${conexoes} de ${limite} conexoes`;
  return conexoes > limite
    ? `${base}: ACIMA DO LIMITE`
    : `${base} (restam ${limite - conexoes})`;
}
