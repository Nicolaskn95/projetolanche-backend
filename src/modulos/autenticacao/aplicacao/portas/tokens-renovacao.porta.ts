export interface TokenRenovacaoGerado {
  /** Vai só para o cookie do navegador. */
  readonly token: string;
  /** SHA-256 do token: é o que fica no banco. */
  readonly hash: string;
}

/** Gera o token de renovação: texto aleatório opaco, não JWT (ARQUITETURA.md, seção 5.2). */
export interface TokensRenovacao {
  gerar(): TokenRenovacaoGerado;
  /** O hash com que o token recebido no cookie é procurado no banco. */
  hashDe(token: string): string;
}

export const TOKENS_RENOVACAO = Symbol('TOKENS_RENOVACAO');
