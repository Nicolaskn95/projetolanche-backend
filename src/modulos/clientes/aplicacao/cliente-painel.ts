import type { ClientePainel } from '../../../contratos';
import type { Cliente } from '../dominio/cliente';

/** O cliente na resposta do painel (RF13): o instante em ISO 8601. */
export function clientePainelDe(cliente: Cliente): ClientePainel {
  return { ...cliente, ultimoPedidoEm: cliente.ultimoPedidoEm.toISOString() };
}
