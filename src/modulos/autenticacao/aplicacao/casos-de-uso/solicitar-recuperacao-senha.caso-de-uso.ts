import type { SolicitarRecuperacaoSenhaEntrada } from '../../../../contratos';
import type { FilaEmail } from '../../../../compartilhado/email/fila-email.porta';
import { JOBS_ENVIO_EMAIL } from '../../../../compartilhado/filas/filas';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import { novoTokenRedefinicao } from '../../dominio/token-redefinicao';
import { normalizarEmail } from '../../dominio/usuario';
import {
  linkRedefinicaoSenha,
  mensagemRedefinicaoSenha,
} from '../mensagem-redefinicao-senha';
import type { RepositorioTokensRedefinicao } from '../portas/repositorio-tokens-redefinicao.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';
import type { TokensOpacos } from '../portas/tokens-opacos.porta';

/**
 * RF22: grava o hash de um token de 1 hora e põe na fila `envio-email` o e-mail com o link.
 * E-mail sem conta termina igual, sem erro e sem e-mail, para não revelar quem é cadastrado.
 */
export class SolicitarRecuperacaoSenha {
  constructor(
    private readonly usuarios: RepositorioUsuarios,
    private readonly tokensRedefinicao: RepositorioTokensRedefinicao,
    private readonly tokensOpacos: TokensOpacos,
    private readonly filaEmail: FilaEmail,
    private readonly relogio: Relogio,
    private readonly urlFrontend: string,
  ) {}

  async executar(entrada: SolicitarRecuperacaoSenhaEntrada): Promise<void> {
    const usuario = await this.usuarios.buscarPorEmail(
      normalizarEmail(entrada.email),
    );
    if (usuario === null) return;
    const { token, hash } = this.tokensOpacos.gerar();
    const registro = novoTokenRedefinicao(usuario, hash, this.relogio.agora());
    await this.tokensRedefinicao.criar(registro);
    await this.filaEmail.enfileirar(JOBS_ENVIO_EMAIL.redefinicaoSenha, {
      tenantId: registro.tenantId,
      mensagem: mensagemRedefinicaoSenha(
        usuario,
        linkRedefinicaoSenha(this.urlFrontend, token),
      ),
    });
  }
}
