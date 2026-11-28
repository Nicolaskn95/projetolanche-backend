import type { PapelUsuario } from '../../../contratos';
import {
  tenantIdDe,
  type TenantId,
} from '../../../compartilhado/tenant/tenant-id';

/** E-mail já em minúsculas: a única forma em que é comparado e gravado. */
export type EmailNormalizado = string & {
  readonly __marca: 'EmailNormalizado';
};

export function normalizarEmail(email: string): EmailNormalizado {
  return email.toLowerCase() as EmailNormalizado;
}

interface DadosUsuario {
  readonly id: string;
  readonly nome: string;
  readonly email: EmailNormalizado;
  /** Hash argon2id. A senha em si nunca é guardada. */
  readonly senhaHash: string;
}

/** Lojista sempre pertence a uma loja; Super Admin nunca (ARQUITETURA-BANCO.md, 4.3). */
export interface UsuarioLojista extends DadosUsuario {
  readonly papel: 'lojista';
  readonly tenantId: TenantId;
}

export interface UsuarioSuperAdmin extends DadosUsuario {
  readonly papel: 'super_admin';
}

export type Usuario = UsuarioLojista | UsuarioSuperAdmin;

export type UsuarioLojistaNovo = Omit<UsuarioLojista, 'id'>;
export type UsuarioSuperAdminNovo = Omit<UsuarioSuperAdmin, 'id'>;

/** Usuário como gravado no banco, antes de passar pelas regras do domínio. */
export interface RegistroUsuario {
  readonly id: string;
  readonly nome: string;
  readonly email: string;
  readonly senhaHash: string;
  readonly papel: PapelUsuario;
  readonly tenantId?: string | null;
}

export function reconstituirUsuario(registro: RegistroUsuario): Usuario {
  const dados = {
    id: registro.id,
    nome: registro.nome,
    email: normalizarEmail(registro.email),
    senhaHash: registro.senhaHash,
  };
  if (registro.papel === 'super_admin')
    return { ...dados, papel: 'super_admin' };
  return {
    ...dados,
    papel: 'lojista',
    tenantId: tenantIdDe(registro.tenantId),
  };
}

/** A loja do usuário: a do lojista, ou null para o Super Admin. */
export function tenantIdDoUsuario(usuario: Usuario): TenantId | null {
  return usuario.papel === 'lojista' ? usuario.tenantId : null;
}
