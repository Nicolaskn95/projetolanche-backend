import { Controller } from '@nestjs/common';

import {
  rotaListarPedidosCliente,
  type HistoricoPedidosCliente,
  type PaginaEntrada,
  type ParametrosCliente,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ListarPedidosCliente } from '../../aplicacao/casos-de-uso/listar-pedidos-cliente.caso-de-uso';

/**
 * Histórico de pedidos de um cliente (RF13). Atendida aqui, e não em `clientes`, para o módulo não
 * importar `pedidos` (seção 2.9). Cliente de outra loja responde CLIENTE_NAO_ENCONTRADO (RNF14).
 */
@Controller()
export class PedidosClienteControlador {
  constructor(private readonly listar: ListarPedidosCliente) {}

  @Rota(rotaListarPedidosCliente)
  listarPedidosCliente(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaListarPedidosCliente, 'parametros')
    { clienteId }: ParametrosCliente,
    @Entrada(rotaListarPedidosCliente, 'consulta') pagina: PaginaEntrada,
  ): Promise<HistoricoPedidosCliente> {
    return this.listar.executar(tenantId, clienteId, pagina);
  }
}
