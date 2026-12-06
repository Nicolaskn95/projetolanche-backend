import type {
  PrazoSessao,
  SessaoExistente,
  SessaoGravada,
} from '../../dominio/sessao';

/**
 * Sem tenantId de propósito (exceção da ARQUITETURA-BACKEND.md, 2.2): a sessão é achada pelo
 * hash do token de renovação, que só o dono do cookie tem, e a do Super Admin não tem loja.
 */
export interface RepositorioSessoes {
  /** Grava a sessão e devolve o `_id` dela, que vai no token de acesso como `sid`. */
  criar(sessao: SessaoGravada): Promise<string>;
  buscarPorTokenHash(tokenHash: string): Promise<SessaoExistente | null>;
  /** A guarda do token confere a sessão a cada requisição (B74): leitura pelo `_id`, sem cache. */
  buscarPorId(id: string): Promise<SessaoExistente | null>;
  prorrogarPorTokenHash(tokenHash: string, prazo: PrazoSessao): Promise<void>;
  /** Encerra a sessão. Sem sessão com esse hash, não faz nada. */
  revogarPorTokenHash(tokenHash: string): Promise<void>;
  /** Encerra todas as sessões do usuário (redefinição de senha, ARQUITETURA.md, 5.2). */
  revogarTodasDoUsuario(usuarioId: string): Promise<void>;
  /** Encerra as sessões do usuário menos a `sessaoMantidaId` e devolve os ids das encerradas (RF39). */
  revogarOutrasDoUsuario(
    usuarioId: string,
    sessaoMantidaId: string,
  ): Promise<string[]>;
}

export const REPOSITORIO_SESSOES = Symbol('REPOSITORIO_SESSOES');
