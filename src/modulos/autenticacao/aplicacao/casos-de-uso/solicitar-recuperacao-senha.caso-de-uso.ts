import type { SolicitarRecuperacaoSenhaEntrada } from '../../../../contratos';
import type { FilaEmail } from '../../../../compartilhado/email/fila-email.porta';
import { JOBS_ENVIO_EMAIL } from '../../../../compartilhado/filas/filas';
import { tenantIdDoUsuario, normalizarEmail } from '../../dominio/usuario';
import type { EmissorLinkSenha } from '../emissor-link-senha';
import { mensagemRedefinicaoSenha } from '../mensagem-redefinicao-senha';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';

/**
 * RF22: grava o hash de um token de 1 hora e põe na fila `envio-email` o e-mail com o link.
 * E-mail sem conta termina igual, sem erro e sem e-mail, para não revelar quem é cadastrado.
 */
export class SolicitarRecuperacaoSenha {
  constructor(
    private readonly usuarios: RepositorioUsuarios,
    private readonly emissorLink: EmissorLinkSenha,
    private readonly filaEmail: FilaEmail,
  ) {}

  async executar(entrada: SolicitarRecuperacaoSenhaEntrada): Promise<void> {
    const usuario = await this.usuarios.buscarPorEmail(
      normalizarEmail(entrada.email),
    );
    if (usuario === null) return;
    const link = await this.emissorLink.emitir(usuario);
    await this.filaEmail.enfileirar(JOBS_ENVIO_EMAIL.redefinicaoSenha, {
      tenantId: tenantIdDoUsuario(usuario),
      mensagem: mensagemRedefinicaoSenha(usuario, link),
    });
  }
}
