import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ResultadoEntregador } from '../../dominio/entregador';

/**
 * Porta oferecida pelo módulo entregadores ao módulo pedidos (exportada pelo EntregadoresModule;
 * ARQUITETURA-BACKEND.md, seção 2.8): o entregador que o despacho vai atribuir ao pedido.
 */
export interface EntregadoresParaPedido {
  /** `nao_encontrado` vale para entregador de outra loja; `inativo` para o desativado. */
  obter(tenantId: TenantId, entregadorId: string): Promise<ResultadoEntregador>;
}

export const ENTREGADORES_PARA_PEDIDO = Symbol('ENTREGADORES_PARA_PEDIDO');
