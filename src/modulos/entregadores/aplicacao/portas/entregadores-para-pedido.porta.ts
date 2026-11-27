import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Entregador, ResultadoEntregador } from '../../dominio/entregador';

/**
 * Porta oferecida pelo módulo entregadores ao módulo pedidos (exportada pelo EntregadoresModule;
 * ARQUITETURA-BACKEND.md, seção 2.8): o entregador que o despacho vai atribuir ao pedido.
 */
export interface EntregadoresParaPedido {
  /** `nao_encontrado` vale para entregador de outra loja; `inativo` para o desativado. */
  obter(tenantId: TenantId, entregadorId: string): Promise<ResultadoEntregador>;
  /** Todos os entregadores da loja, ativos e inativos, na ordem de cadastro (contagem, RF28). */
  listarDaLoja(
    tenantId: TenantId,
  ): Promise<Pick<Entregador, 'id' | 'nome' | 'ativo'>[]>;
}

export const ENTREGADORES_PARA_PEDIDO = Symbol('ENTREGADORES_PARA_PEDIDO');
