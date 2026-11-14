import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { tokenRedefinicaoInvalido } from './erros-autenticacao';
import { tenantIdDoUsuario, type Usuario } from './usuario';

/** O link de redefinição vale 1 hora (RF22). */
const VALIDADE_MILISSEGUNDOS = 3_600_000;

/** Token de redefinição como fica em `tokens_redefinicao_senha` (ARQUITETURA-BANCO.md, 4.15). */
export interface TokenRedefinicao {
  readonly usuarioId: string;
  /** null para o Super Admin, que não tem loja. */
  readonly tenantId: TenantId | null;
  /** SHA-256 do token enviado por e-mail; o token em si nunca é gravado. */
  readonly tokenHash: string;
  readonly expiraEm: Date;
  /** Preenchido no uso: token usado não vale mais. */
  readonly usadoEm: Date | null;
}

export interface TokenRedefinicaoUsado extends TokenRedefinicao {
  readonly usadoEm: Date;
}

export function novoTokenRedefinicao(
  usuario: Usuario,
  tokenHash: string,
  agora: Date,
): TokenRedefinicao {
  return {
    usuarioId: usuario.id,
    tenantId: tenantIdDoUsuario(usuario),
    tokenHash,
    expiraEm: new Date(agora.getTime() + VALIDADE_MILISSEGUNDOS),
    usadoEm: null,
  };
}

/**
 * Uso único dentro da validade (RF22). Inexistente, vencido ou já usado: o mesmo erro, para não
 * revelar qual dos casos aconteceu. O índice TTL apaga o token vencido só de tempos em tempos;
 * por isso a validade é conferida aqui também.
 */
export function usarTokenRedefinicao(
  token: TokenRedefinicao | null,
  agora: Date,
): TokenRedefinicaoUsado {
  if (token === null || token.usadoEm !== null)
    throw tokenRedefinicaoInvalido();
  if (agora.getTime() >= token.expiraEm.getTime())
    throw tokenRedefinicaoInvalido();
  return { ...token, usadoEm: agora };
}
