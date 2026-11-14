import type { RepositorioUsuarios } from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-usuarios.porta';
import { emailJaCadastrado } from '../../src/modulos/autenticacao/dominio/erros-autenticacao';
import type {
  EmailNormalizado,
  Usuario,
  UsuarioLojista,
  UsuarioLojistaNovo,
} from '../../src/modulos/autenticacao/dominio/usuario';
import { proximoId } from './ids';

/** Repositório de usuários em memória, com o e-mail único como o índice do MongoDB. */
export class RepositorioUsuariosMemoria implements RepositorioUsuarios {
  usuarios: Usuario[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  inserirLojista(usuario: UsuarioLojistaNovo): Promise<UsuarioLojista> {
    this.aoGravar();
    if (this.usuarios.some((existente) => existente.email === usuario.email)) {
      return Promise.reject(emailJaCadastrado());
    }
    const criado = { ...usuario, id: proximoId() };
    this.usuarios.push(criado);
    return Promise.resolve(criado);
  }

  buscarPorEmail(email: EmailNormalizado): Promise<Usuario | null> {
    return Promise.resolve(
      this.usuarios.find((usuario) => usuario.email === email) ?? null,
    );
  }

  buscarPorId(id: string): Promise<Usuario | null> {
    return Promise.resolve(
      this.usuarios.find((usuario) => usuario.id === id) ?? null,
    );
  }
}
