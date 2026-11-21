/**
 * Gera o texto aleatório dos tokens opacos (ARQUITETURA-BACKEND.md, seção 2.6, "Tokens"): o de
 * renovação da sessão e o de redefinição de senha, que o módulo autenticacao grava como hash, e o
 * de acompanhamento do pedido (RF17), gravado como veio.
 */
export interface TokensAleatorios {
  gerar(): string;
}

export const TOKENS_ALEATORIOS = Symbol('TOKENS_ALEATORIOS');
