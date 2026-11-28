import type { LojistaDaLoja } from '../../src/modulos/autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { RepositorioUsuarios } from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-usuarios.porta';
import { emailJaCadastrado } from '../../src/modulos/autenticacao/dominio/erros-autenticacao';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import {
  tenantIdDoUsuario,
  type EmailNormalizado,
  type Usuario,
  type UsuarioLojista,
  type UsuarioLojistaNovo,
  type UsuarioSuperAdmin,
  type UsuarioSuperAdminNovo,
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

  inserirSuperAdmin(
    usuario: UsuarioSuperAdminNovo,
  ): Promise<UsuarioSuperAdmin> {
    this.aoGravar();
    if (this.usuarios.some((existente) => existente.email === usuario.email)) {
      return Promise.reject(emailJaCadastrado());
    }
    const criado = { ...usuario, id: proximoId() };
    this.usuarios.push(criado);
    return Promise.resolve(criado);
  }

  existeSuperAdmin(): Promise<boolean> {
    return Promise.resolve(
      this.usuarios.some((usuario) => usuario.papel === 'super_admin'),
    );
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

  atualizarSenha(
    id: string,
    tenantId: TenantId | null,
    senhaHash: string,
  ): Promise<void> {
    this.aoGravar();
    this.usuarios = this.usuarios.map((usuario) =>
      usuario.id === id && tenantIdDoUsuario(usuario) === tenantId
        ? { ...usuario, senhaHash }
        : usuario,
    );
    return Promise.resolve();
  }

  listarPorLojas(tenantIds: readonly TenantId[]): Promise<LojistaDaLoja[]> {
    return Promise.resolve(
      this.usuarios.flatMap((usuario) =>
        usuario.papel === 'lojista' && tenantIds.includes(usuario.tenantId)
          ? [
              {
                tenantId: usuario.tenantId,
                nome: usuario.nome,
                email: usuario.email,
              },
            ]
          : [],
      ),
    );
  }
}
