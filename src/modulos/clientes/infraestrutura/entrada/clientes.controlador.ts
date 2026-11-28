import { Controller } from '@nestjs/common';

import {
  rotaListarClientes,
  type ListaClientes,
  type PaginaEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ListarClientes } from '../../aplicacao/casos-de-uso/listar-clientes.caso-de-uso';

/** Lista de clientes do painel (RF13). A loja é sempre a do token de acesso. */
@Controller()
export class ClientesControlador {
  constructor(private readonly listar: ListarClientes) {}

  @Rota(rotaListarClientes)
  listarClientes(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaListarClientes, 'consulta') pagina: PaginaEntrada,
  ): Promise<ListaClientes> {
    return this.listar.executar(tenantId, pagina);
  }
}
