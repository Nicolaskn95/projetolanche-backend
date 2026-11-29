import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import { novoTokenRedefinicao } from '../dominio/token-redefinicao';
import type { Usuario } from '../dominio/usuario';
import { linkRedefinicaoSenha } from './mensagem-redefinicao-senha';
import type { RepositorioTokensRedefinicao } from './portas/repositorio-tokens-redefinicao.porta';
import type { TokensOpacos } from './portas/tokens-opacos.porta';

/**
 * RF22: grava o hash de um token de 1 hora para o usuário e devolve o link com o token, que só
 * existe aqui e no e-mail. Serve à recuperação de senha e ao e-mail de conta criada (RF14).
 */
export class EmissorLinkSenha {
  constructor(
    private readonly tokensRedefinicao: RepositorioTokensRedefinicao,
    private readonly tokensOpacos: TokensOpacos,
    private readonly relogio: Relogio,
    private readonly urlFrontend: string,
  ) {}

  async emitir(usuario: Usuario): Promise<string> {
    const { token, hash } = this.tokensOpacos.gerar();
    await this.tokensRedefinicao.criar(
      novoTokenRedefinicao(usuario, hash, this.relogio.agora()),
    );
    return linkRedefinicaoSenha(this.urlFrontend, token);
  }
}
