import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Loja, LojaNova } from '../../dominio/loja';

export interface RepositorioLojas {
  /** Grava a loja nova. Slug já usado: erro SLUG_INDISPONIVEL. */
  inserir(loja: LojaNova): Promise<Loja>;
  /** O `_id` da loja é o próprio tenantId. */
  buscarPorId(tenantId: TenantId): Promise<Loja | null>;
}

export const REPOSITORIO_LOJAS = Symbol('REPOSITORIO_LOJAS');
