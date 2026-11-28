import {
  TAMANHO_PAGINA_PEDIDOS_CLIENTE,
  type HistoricoPedidosCliente,
  type PaginaEntrada,
} from '../../../../contratos';
import { lerCursor, paginar } from '../../../../compartilhado/paginacao/cursor';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Clientes } from '../../../clientes/aplicacao/portas/clientes.porta';
import { clienteNaoEncontrado } from '../../../clientes/dominio/cliente';
import type { Pedido } from '../../dominio/pedido';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

function pedidoHistoricoDe({
  id,
  numero,
  criadoEm,
  status,
  tipo,
  total,
}: Pedido) {
  return { id, numero, criadoEm: criadoEm.toISOString(), status, tipo, total };
}

/**
 * Histórico de um cliente da loja da sessão (RF13): o cliente e todos os pedidos dele, em qualquer
 * status, do mais recente para o mais antigo, em páginas de `TAMANHO_PAGINA_PEDIDOS_CLIENTE`.
 * Cliente de outra loja é CLIENTE_NAO_ENCONTRADO (RNF14).
 */
export class ListarPedidosCliente {
  constructor(
    private readonly clientes: Clientes,
    private readonly pedidos: RepositorioPedidos,
  ) {}

  async executar(
    tenantId: TenantId,
    clienteId: string,
    { cursor }: PaginaEntrada,
  ): Promise<HistoricoPedidosCliente> {
    const depoisDe = cursor === undefined ? null : lerCursor(cursor);
    const cliente = await this.clientes.obter(tenantId, clienteId);
    if (cliente === null) throw clienteNaoEncontrado();
    const lidos = await this.pedidos.listarPorCliente(
      tenantId,
      clienteId,
      depoisDe,
      TAMANHO_PAGINA_PEDIDOS_CLIENTE + 1,
    );
    const { itens, proximoCursor } = paginar(
      lidos,
      TAMANHO_PAGINA_PEDIDOS_CLIENTE,
      ({ id, criadoEm }) => ({ id, data: criadoEm }),
    );
    return { cliente, pedidos: itens.map(pedidoHistoricoDe), proximoCursor };
  }
}
