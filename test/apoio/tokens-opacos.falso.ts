import type {
  TokenOpacoGerado,
  TokensOpacos,
} from '../../src/modulos/autenticacao/aplicacao/portas/tokens-opacos.porta';

/** Tokens previsíveis: `<prefixo>-1`, `<prefixo>-2`... com hash `sha256(<token>)`. */
export class TokensOpacosFalso implements TokensOpacos {
  private gerados = 0;

  constructor(private readonly prefixo: string) {}

  gerar(): TokenOpacoGerado {
    this.gerados += 1;
    const token = `${this.prefixo}-${this.gerados}`;
    return { token, hash: this.hashDe(token) };
  }

  hashDe(token: string): string {
    return `sha256(${token})`;
  }
}
