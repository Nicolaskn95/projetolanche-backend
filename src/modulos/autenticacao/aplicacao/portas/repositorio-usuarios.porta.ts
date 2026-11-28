import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  EmailNormalizado,
  Usuario,
  UsuarioLojista,
  UsuarioLojistaNovo,
  UsuarioSuperAdmin,
  UsuarioSuperAdminNovo,
} from '../../dominio/usuario';
import type { LojistasDaLojaConsulta } from './lojistas-da-loja.porta';

export interface RepositorioUsuarios extends LojistasDaLojaConsulta {
  /** Grava o lojista novo. E-mail já usado: erro EMAIL_JA_CADASTRADO. */
  inserirLojista(usuario: UsuarioLojistaNovo): Promise<UsuarioLojista>;
  /** Grava o Super Admin, sem tenantId. E-mail já usado: erro EMAIL_JA_CADASTRADO. */
  inserirSuperAdmin(usuario: UsuarioSuperAdminNovo): Promise<UsuarioSuperAdmin>;
  /** Sem tenantId de propósito: o Super Admin não pertence a nenhuma loja (4.3). */
  existeSuperAdmin(): Promise<boolean>;
  /**
   * Sem tenantId de propósito (exceção da ARQUITETURA-BANCO.md, 4.3): o login é só por
   * e-mail e senha, sem informar a loja, e o e-mail é único em toda a plataforma.
   */
  buscarPorEmail(email: EmailNormalizado): Promise<Usuario | null>;
  /** Sem tenantId de propósito (exceção da 4.3): a renovação acha o usuário pela sessão. */
  buscarPorId(id: string): Promise<Usuario | null>;
  /**
   * Troca o hash da senha do usuário daquela loja (`tenantId` null: Super Admin). Usuário de
   * outra loja não é alterado.
   */
  atualizarSenha(
    id: string,
    tenantId: TenantId | null,
    senhaHash: string,
  ): Promise<void>;
}

export const REPOSITORIO_USUARIOS = Symbol('REPOSITORIO_USUARIOS');
