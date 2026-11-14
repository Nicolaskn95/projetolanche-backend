import type { RepositorioTokensRedefinicao } from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-tokens-redefinicao.porta';
import type {
  TokenRedefinicao,
  TokenRedefinicaoUsado,
} from '../../src/modulos/autenticacao/dominio/token-redefinicao';

export class RepositorioTokensRedefinicaoMemoria implements RepositorioTokensRedefinicao {
  tokens: TokenRedefinicao[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  criar(token: TokenRedefinicao): Promise<void> {
    this.tokens.push(token);
    return Promise.resolve();
  }

  buscarPorTokenHash(tokenHash: string): Promise<TokenRedefinicao | null> {
    return Promise.resolve(
      this.tokens.find((token) => token.tokenHash === tokenHash) ?? null,
    );
  }

  /** Como o updateOne condicional do MongoDB: só grava se ainda não houver uso. */
  registrarUso(usado: TokenRedefinicaoUsado): Promise<boolean> {
    this.aoGravar();
    const livre = this.tokens.find(
      (token) => token.tokenHash === usado.tokenHash && token.usadoEm === null,
    );
    if (livre === undefined) return Promise.resolve(false);
    this.tokens = this.tokens.map((token) =>
      token === livre ? { ...token, usadoEm: usado.usadoEm } : token,
    );
    return Promise.resolve(true);
  }
}
