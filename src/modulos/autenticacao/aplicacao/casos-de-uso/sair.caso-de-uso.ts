import type { RepositorioSessoes } from '../portas/repositorio-sessoes.porta';
import type { TokensOpacos } from '../portas/tokens-opacos.porta';

/** Encerra a sessão do cookie. Sem cookie ou sem sessão, não há o que encerrar e não é erro. */
export class Sair {
  constructor(
    private readonly sessoes: RepositorioSessoes,
    private readonly tokensRenovacao: TokensOpacos,
  ) {}

  async executar(tokenRenovacao: string | null): Promise<void> {
    if (tokenRenovacao === null) return;
    await this.sessoes.revogarPorTokenHash(
      this.tokensRenovacao.hashDe(tokenRenovacao),
    );
  }
}
