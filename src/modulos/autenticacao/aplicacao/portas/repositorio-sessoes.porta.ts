import type { PrazoSessao, SessaoGravada } from '../../dominio/sessao';

/**
 * Sem tenantId de propósito (exceção da ARQUITETURA-BACKEND.md, 2.2): a sessão é achada pelo
 * hash do token de renovação, que só o dono do cookie tem, e a do Super Admin não tem loja.
 */
export interface RepositorioSessoes {
  criar(sessao: SessaoGravada): Promise<void>;
  buscarPorTokenHash(tokenHash: string): Promise<SessaoGravada | null>;
  prorrogarPorTokenHash(tokenHash: string, prazo: PrazoSessao): Promise<void>;
  /** Encerra a sessão. Sem sessão com esse hash, não faz nada. */
  revogarPorTokenHash(tokenHash: string): Promise<void>;
  /** Encerra todas as sessões do usuário (redefinição de senha, ARQUITETURA.md, 5.2). */
  revogarTodasDoUsuario(usuarioId: string): Promise<void>;
}

export const REPOSITORIO_SESSOES = Symbol('REPOSITORIO_SESSOES');
