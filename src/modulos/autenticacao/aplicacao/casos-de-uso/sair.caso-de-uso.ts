import type { RepositorioSessoes } from '../portas/repositorio-sessoes.porta';
import type { TokensRenovacao } from '../portas/tokens-renovacao.porta';

/** Encerra a sessão do cookie. Sem cookie ou sem sessão, não há o que encerrar e não é erro. */
export class Sair {
  constructor(
    private readonly sessoes: RepositorioSessoes,
    private readonly tokensRenovacao: TokensRenovacao,
  ) {}

  async executar(tokenRenovacao: string | null): Promise<void> {
    if (tokenRenovacao === null) return;
    await this.sessoes.revogarPorTokenHash(
      this.tokensRenovacao.hashDe(tokenRenovacao),
    );
  }
}
