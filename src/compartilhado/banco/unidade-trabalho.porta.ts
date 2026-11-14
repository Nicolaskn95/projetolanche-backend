/**
 * Porta de unidade de trabalho: as gravações feitas dentro de `executar` são confirmadas juntas,
 * ou nenhuma é, se o trabalho lançar um erro. O erro chega a quem chamou sem mudança.
 */
export interface UnidadeTrabalho {
  executar<T>(trabalho: () => Promise<T>): Promise<T>;
}

export const UNIDADE_TRABALHO = Symbol('UNIDADE_TRABALHO');
