import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { Clientes } from '../../clientes/aplicacao/portas/clientes.porta';
import type { CuponsParaPedido } from '../../cupons/aplicacao/portas/cupons-para-pedido.porta';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/** As portas que apagam os dados de um cliente (RNF09, E7-2 a). */
export interface PortasAnonimizacao {
  readonly clientes: Pick<Clientes, 'anonimizar'>;
  readonly pedidos: Pick<RepositorioPedidos, 'anonimizarDoCliente'>;
  readonly cupons: Pick<CuponsParaPedido, 'anonimizarUsos'>;
}

/**
 * Apaga os dados do cliente, dos pedidos dele (inclusive o motivo do cancelamento, G2) e dos usos
 * de cupom desses pedidos. `false` se o cliente não existe na loja ou já foi anonimizado: nada muda.
 * Chamada dentro de uma unidade de trabalho. O cliente vem antes dos pedidos: a anonimização dele
 * toma o documento que um pedido simultâneo também grava, e a transação concorrente é repetida.
 */
export async function anonimizarCliente(
  portas: PortasAnonimizacao,
  tenantId: TenantId,
  clienteId: string,
  instante: Date,
): Promise<boolean> {
  if (!(await portas.clientes.anonimizar(tenantId, clienteId, instante))) {
    return false;
  }
  const pedidoIds = await portas.pedidos.anonimizarDoCliente(
    tenantId,
    clienteId,
  );
  await portas.cupons.anonimizarUsos(tenantId, pedidoIds);
  return true;
}
