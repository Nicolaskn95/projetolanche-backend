import type {
  TokenRenovacaoGerado,
  TokensRenovacao,
} from '../../src/modulos/autenticacao/aplicacao/portas/tokens-renovacao.porta';

export class TokensRenovacaoFalso implements TokensRenovacao {
  private gerados = 0;

  gerar(): TokenRenovacaoGerado {
    this.gerados += 1;
    const token = `token-renovacao-${this.gerados}`;
    return { token, hash: this.hashDe(token) };
  }

  hashDe(token: string): string {
    return `sha256(${token})`;
  }
}
