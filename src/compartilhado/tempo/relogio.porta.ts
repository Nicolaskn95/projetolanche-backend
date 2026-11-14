/** Porta de saída para o instante atual, para que regras com data sejam testáveis. */
export interface Relogio {
  agora(): Date;
}

export const RELOGIO = Symbol('RELOGIO');
