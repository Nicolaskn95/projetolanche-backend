/**
 * Emissão de um evento do servidor para uma sala de um canal (ARQUITETURA-BACKEND.md, seção 2.6,
 * "Tempo real"). Usada pelos adaptadores dos módulos, que montam a carga no formato do contrato.
 */
export interface EmissorTempoReal {
  emitir(
    namespace: string,
    sala: string,
    nomeEvento: string,
    carga: unknown,
  ): void;
  /** Derruba as conexões que estão na sala do canal (RF39: sessão encerrada). */
  desconectar(namespace: string, sala: string): void;
}

export const EMISSOR_TEMPO_REAL = Symbol('EMISSOR_TEMPO_REAL');
