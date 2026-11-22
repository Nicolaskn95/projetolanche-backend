import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Estados de uso único do OAuth com o provedor PIX (ARQUITETURA-BANCO.md, 4.15). Guardam só o
 * SHA-256 do estado (RNF08).
 */
export interface RepositorioEstadosConexaoPix {
  criar(tenantId: TenantId, estado: string, expiraEm: Date): Promise<void>;
  /**
   * Apaga e confere numa operação só: `true` se o estado era dessa loja e ainda valia em
   * `agora`. Qualquer outro caso (outra loja, vencido, já usado, inventado) é `false`.
   */
  consumir(tenantId: TenantId, estado: string, agora: Date): Promise<boolean>;
}

export const REPOSITORIO_ESTADOS_CONEXAO_PIX = Symbol(
  'REPOSITORIO_ESTADOS_CONEXAO_PIX',
);
