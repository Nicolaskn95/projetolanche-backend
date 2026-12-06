/**
 * Derruba as conexões do tempo real das sessões encerradas (RF39). Quem usa trata a falha como
 * erro de log: a guarda do token já barra essas sessões.
 */
export interface EncerradorConexoesSessao {
  encerrar(sids: readonly string[]): void;
}

export const ENCERRADOR_CONEXOES_SESSAO = Symbol('ENCERRADOR_CONEXOES_SESSAO');
