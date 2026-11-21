import type { ResolucaoTenant } from '../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { pedidoNaoEncontrado } from '../dominio/erros-pedido';
import type { Pedido } from '../dominio/pedido';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/**
 * O pedido da página de acompanhamento: a loja vem do slug e o pedido é procurado pelo token
 * dentro dela (ARQUITETURA.md, seção 5.3). Token de outra loja ou inexistente: PEDIDO_NAO_ENCONTRADO.
 */
export async function pedidoDoAcompanhamento(
  resolucao: ResolucaoTenant,
  pedidos: RepositorioPedidos,
  slug: string,
  tokenAcompanhamento: string,
): Promise<{ readonly tenantId: TenantId; readonly pedido: Pedido }> {
  const tenantId = await resolucao.porSlug(slug);
  const pedido = await pedidos.buscarPorChave(tenantId, {
    tokenAcompanhamento,
  });
  if (pedido === null) throw pedidoNaoEncontrado();
  return { tenantId, pedido };
}
