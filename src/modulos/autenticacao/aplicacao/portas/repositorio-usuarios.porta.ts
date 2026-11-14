import type {
  EmailNormalizado,
  Usuario,
  UsuarioLojista,
  UsuarioLojistaNovo,
} from '../../dominio/usuario';

export interface RepositorioUsuarios {
  /** Grava o lojista novo. E-mail já usado: erro EMAIL_JA_CADASTRADO. */
  inserirLojista(usuario: UsuarioLojistaNovo): Promise<UsuarioLojista>;
  /**
   * Sem tenantId de propósito (exceção da ARQUITETURA-BANCO.md, 4.3): o login é só por
   * e-mail e senha, sem informar a loja, e o e-mail é único em toda a plataforma.
   */
  buscarPorEmail(email: EmailNormalizado): Promise<Usuario | null>;
}

export const REPOSITORIO_USUARIOS = Symbol('REPOSITORIO_USUARIOS');
