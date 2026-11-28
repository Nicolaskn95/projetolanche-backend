import {
  TAMANHO_PAGINA_CLIENTES,
  type ListaClientes,
  type PaginaEntrada,
} from '../../../../contratos';
import { lerCursor, paginar } from '../../../../compartilhado/paginacao/cursor';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { clientePainelDe } from '../cliente-painel';
import type { RepositorioClientes } from '../portas/repositorio-clientes.porta';

/**
 * Clientes da loja da sessão (RF13), do último pedido mais recente para o mais antigo, em páginas
 * de `TAMANHO_PAGINA_CLIENTES`. A consulta lê um além da página para saber se há a seguinte.
 */
export class ListarClientes {
  constructor(private readonly clientes: RepositorioClientes) {}

  async executar(
    tenantId: TenantId,
    { cursor }: PaginaEntrada,
  ): Promise<ListaClientes> {
    const depoisDe = cursor === undefined ? null : lerCursor(cursor);
    const lidos = await this.clientes.listarPagina(
      tenantId,
      depoisDe,
      TAMANHO_PAGINA_CLIENTES + 1,
    );
    const { itens, proximoCursor } = paginar(
      lidos,
      TAMANHO_PAGINA_CLIENTES,
      ({ id, ultimoPedidoEm }) => ({ id, data: ultimoPedidoEm }),
    );
    return { clientes: itens.map(clientePainelDe), proximoCursor };
  }
}
