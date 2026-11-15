/**
 * Porta de saída do limite de requisições (RNF08): conta as requisições de uma chave dentro de
 * uma janela fixa, que começa na primeira requisição e dura `janelaSegundos`.
 */
export interface ContadorRequisicoes {
  /** Soma uma requisição à chave e devolve o total da janela atual, já com esta. */
  contar(chave: string, janelaSegundos: number): Promise<number>;
}

export const CONTADOR_REQUISICOES = Symbol('CONTADOR_REQUISICOES');

/** Quanto a guarda espera pelo contador antes de deixar a requisição seguir sem limite. */
export const TEMPO_LIMITE_CONTADOR_MS = Symbol('TEMPO_LIMITE_CONTADOR_MS');
