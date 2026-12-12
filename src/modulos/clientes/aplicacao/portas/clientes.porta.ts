import type {
  ClientePainel,
  Coordenadas,
  EnderecoEntrega,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** Quem fez o pedido (RF04) e, no Delivery, para onde (RF16; `null` na Retirada). */
export interface ClienteDoPedido {
  readonly nome: string;
  readonly whatsapp: string;
  readonly endereco: EnderecoEntrega | null;
  /** O ponto confirmado no mapa do pedido no modo raio (p13); `null` no modo bairro e na Retirada. */
  readonly pontoEntrega: Coordenadas | null;
}

/**
 * Porta oferecida pelo módulo clientes ao módulo pedidos (exportada pelo ClientesModule;
 * ARQUITETURA-BACKEND.md, seção 2.6). Nada devolve o cliente nem os endereços dele ao cliente
 * final (E2-1 revista); `obter` serve só ao histórico do lojista (RF13).
 */
export interface Clientes {
  /**
   * Acha o cliente da loja pelo WhatsApp (RF04) ou o cria, e registra o pedido: o nome passa a ser
   * o informado, `totalPedidos` soma 1, `ultimoPedidoEm` recebe o instante e o endereço é guardado
   * sem repetir (RF16); o endereço repetido troca o ponto pelo do pedido mais recente (S6-10). Devolve o `_id` do cliente. Chamada dentro da unidade de trabalho do pedido.
   */
  registrarPedido(
    tenantId: TenantId,
    cliente: ClienteDoPedido,
    instante: Date,
  ): Promise<string>;
  /** O cliente da loja com o id, como o painel o vê; `null` se não existir nela (RNF14). */
  obter(tenantId: TenantId, clienteId: string): Promise<ClientePainel | null>;
  /**
   * Exclusão dos dados (RNF09, E7-2 a): apaga nome, WhatsApp e endereços do cliente da loja e
   * grava `anonimizadoEm`. `false` se o cliente não existe na loja ou já foi anonimizado. Chamada
   * dentro da unidade de trabalho da exclusão.
   */
  anonimizar(
    tenantId: TenantId,
    clienteId: string,
    instante: Date,
  ): Promise<boolean>;
}

export const CLIENTES = Symbol('CLIENTES');
