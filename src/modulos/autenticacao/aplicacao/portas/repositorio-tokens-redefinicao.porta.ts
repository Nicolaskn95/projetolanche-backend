import type {
  TokenRedefinicao,
  TokenRedefinicaoUsado,
} from '../../dominio/token-redefinicao';

/**
 * Sem tenantId de propósito (exceção da ARQUITETURA-BACKEND.md, 2.2): o token é achado pelo
 * hash do link, que só o dono do e-mail tem, e o do Super Admin não tem loja.
 */
export interface RepositorioTokensRedefinicao {
  criar(token: TokenRedefinicao): Promise<void>;
  buscarPorTokenHash(tokenHash: string): Promise<TokenRedefinicao | null>;
  /**
   * Grava o uso só se o token ainda não tinha sido usado, numa operação atômica. Devolve false
   * quando outro uso chegou antes: o token vale uma única vez mesmo com dois pedidos ao mesmo tempo.
   */
  registrarUso(token: TokenRedefinicaoUsado): Promise<boolean>;
}

export const REPOSITORIO_TOKENS_REDEFINICAO = Symbol(
  'REPOSITORIO_TOKENS_REDEFINICAO',
);
