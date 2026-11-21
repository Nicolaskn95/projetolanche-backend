import type { EnderecoEntrega } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** O que um pedido muda no cliente da loja. */
export interface PedidoDoCliente {
  readonly nome: string;
  readonly ultimoPedidoEm: Date;
  /** Endereços que ainda não estão salvos, acrescentados no fim da lista. */
  readonly enderecosNovos: readonly EnderecoEntrega[];
}

export interface RepositorioClientes {
  /** Endereços salvos do cliente da loja com o WhatsApp, na ordem salva; vazio sem cliente. */
  enderecosDe(tenantId: TenantId, whatsapp: string): Promise<EnderecoEntrega[]>;
  /**
   * Cria o cliente da loja com o WhatsApp, se não existe, e grava nele o pedido, somando 1 a
   * `totalPedidos`. Devolve o `_id` do cliente.
   */
  registrarPedido(
    tenantId: TenantId,
    whatsapp: string,
    pedido: PedidoDoCliente,
  ): Promise<string>;
}

export const REPOSITORIO_CLIENTES = Symbol('REPOSITORIO_CLIENTES');
