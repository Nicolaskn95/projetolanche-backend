import type {
  ConteudoTokenAcesso,
  LojaSessao,
  Sessao,
} from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { UsuarioLojista, UsuarioSuperAdmin } from './usuario';

const MILISSEGUNDOS_POR_DIA = 86_400_000;

/** Quem inicia a sessão: o lojista com a sua loja, ou o Super Admin, que não tem loja. */
export type Titular =
  | { readonly usuario: UsuarioLojista; readonly loja: LojaSessao }
  | { readonly usuario: UsuarioSuperAdmin; readonly loja: null };

/** Sessão a gravar na coleção `sessoes` (ARQUITETURA-BANCO.md, 4.15). */
export interface SessaoNova {
  readonly usuarioId: string;
  readonly tenantId: TenantId | null;
  /** SHA-256 do token de renovação; o token em si nunca é gravado. */
  readonly tokenHash: string;
  readonly ultimoUsoEm: Date;
  readonly expiraEm: Date;
}

export interface TokenAcessoEmitido {
  readonly token: string;
  readonly validadeSegundos: number;
}

export function novaSessao(
  titular: Titular,
  tokenHash: string,
  agora: Date,
  validadeDias: number,
): SessaoNova {
  return {
    usuarioId: titular.usuario.id,
    tenantId: titular.loja === null ? null : titular.usuario.tenantId,
    tokenHash,
    ultimoUsoEm: agora,
    expiraEm: new Date(agora.getTime() + validadeDias * MILISSEGUNDOS_POR_DIA),
  };
}

/** O tenantId do lojista vai no token de acesso e de nenhum outro lugar (RNF08). */
export function conteudoTokenAcesso(titular: Titular): ConteudoTokenAcesso {
  const sub = titular.usuario.id;
  if (titular.loja === null) return { sub, papel: 'super_admin' };
  return { sub, papel: 'lojista', tenantId: titular.usuario.tenantId };
}

/** Corpo da sessão devolvida ao front-end (sessaoSchema). Nunca leva o hash da senha. */
export function montarSessao(
  titular: Titular,
  tokenAcesso: TokenAcessoEmitido,
): Sessao {
  const { id, nome, email } = titular.usuario;
  const base = {
    tokenAcesso: tokenAcesso.token,
    validadeSegundos: tokenAcesso.validadeSegundos,
    usuario: { id, nome, email },
  };
  if (titular.loja === null) return { ...base, papel: 'super_admin' };
  return { ...base, papel: 'lojista', loja: titular.loja };
}
