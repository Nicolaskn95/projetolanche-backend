import type { LojaPublica } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Porta oferecida pelo módulo lojas ao cardápio público (exportada pelo LojasModule): os dados
 * da loja que o cliente final vê, com `aberta` calculada no instante atual (RF23).
 */
export interface LojasPublicas {
  /** Loja inexistente: LOJA_NAO_ENCONTRADA. */
  obter(tenantId: TenantId): Promise<LojaPublica>;
}

export const LOJAS_PUBLICAS = Symbol('LOJAS_PUBLICAS');
