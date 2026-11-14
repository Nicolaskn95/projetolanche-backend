import type { RedefinirSenhaEntrada } from '../../../../contratos';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import { tokenRedefinicaoInvalido } from '../../dominio/erros-autenticacao';
import { usarTokenRedefinicao } from '../../dominio/token-redefinicao';
import type { HashSenha } from '../portas/hash-senha.porta';
import type { RepositorioSessoes } from '../portas/repositorio-sessoes.porta';
import type { RepositorioTokensRedefinicao } from '../portas/repositorio-tokens-redefinicao.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';
import type { TokensOpacos } from '../portas/tokens-opacos.porta';

/**
 * RF22: troca a senha pelo token do link, que vale 1 hora e uma única vez, e encerra todas as
 * sessões do usuário. Não inicia sessão: o usuário entra em seguida com a senha nova.
 */
export class RedefinirSenha {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly tokensRedefinicao: RepositorioTokensRedefinicao,
    private readonly usuarios: RepositorioUsuarios,
    private readonly sessoes: RepositorioSessoes,
    private readonly tokensOpacos: TokensOpacos,
    private readonly hashSenha: HashSenha,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: RedefinirSenhaEntrada): Promise<void> {
    const usado = usarTokenRedefinicao(
      await this.tokensRedefinicao.buscarPorTokenHash(
        this.tokensOpacos.hashDe(entrada.token),
      ),
      this.relogio.agora(),
    );
    const senhaHash = await this.hashSenha.gerar(entrada.novaSenha);
    await this.unidade.executar(async () => {
      // Outro pedido com o mesmo link pode ter usado o token depois da leitura acima.
      if (!(await this.tokensRedefinicao.registrarUso(usado)))
        throw tokenRedefinicaoInvalido();
      await this.usuarios.atualizarSenha(
        usado.usuarioId,
        usado.tenantId,
        senhaHash,
      );
      await this.sessoes.revogarTodasDoUsuario(usado.usuarioId);
    });
  }
}
