export interface TokenOpacoGerado {
  /** Vai só para o titular: o cookie de renovação ou o link do e-mail de redefinição. */
  readonly token: string;
  /** SHA-256 do token: é o que fica no banco. */
  readonly hash: string;
}

/**
 * Gera tokens opacos (texto aleatório, não JWT) cujo banco guarda só o hash: o de renovação
 * da sessão (ARQUITETURA.md, seção 5.2) e o do link de redefinição de senha (RF22).
 */
export interface TokensOpacos {
  gerar(): TokenOpacoGerado;
  /** O hash com que o token recebido (cookie ou link) é procurado no banco. */
  hashDe(token: string): string;
}

export const TOKENS_OPACOS = Symbol('TOKENS_OPACOS');
