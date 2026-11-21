import type { CriarPedidoEntrada, PedidoPublico } from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { CardapioParaPedido } from '../../../cardapio/aplicacao/portas/cardapio-para-pedido.porta';
import type { ZonasEntrega } from '../../../entregas/aplicacao/portas/zonas-entrega.porta';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import {
  conferirPedido,
  type ContextoDoPedido,
  type Pedido,
} from '../../dominio/pedido';
import type { GravacaoPedido } from '../gravacao-pedido';
import { pedidoPublicoDe } from '../pedido-publico';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import {
  ChaveIdempotenciaJaUsada,
  type RepositorioPedidos,
} from '../portas/repositorio-pedidos.porta';

/**
 * Cria o pedido com Dinheiro ou Cartão na Entrega (RF03 a RF06, RF16, RF20, RF25), na ordem da
 * seção 11.10 do ARQUITETURA.md. Idempotente (RNF10): a chave já usada na loja devolve o pedido
 * criado com ela, sem conferir nada de novo e sem avisar o painel de novo.
 */
export class CriarPedido {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
    private readonly lojas: LojasParaPedido,
    private readonly zonas: ZonasEntrega,
    private readonly cardapio: CardapioParaPedido,
    private readonly gravacao: GravacaoPedido,
    private readonly notificador: NotificadorPedidos,
  ) {}

  async executar(
    slug: string,
    entrada: CriarPedidoEntrada,
  ): Promise<PedidoPublico> {
    const tenantId = await this.resolucao.porSlug(slug);
    return pedidoPublicoDe(await this.pedidoDaChave(tenantId, entrada));
  }

  private async pedidoDaChave(
    tenantId: TenantId,
    entrada: CriarPedidoEntrada,
  ): Promise<Pedido> {
    const existente = await this.pedidos.buscarPorChave(tenantId, {
      chaveIdempotencia: entrada.chaveIdempotencia,
    });
    if (existente !== null) return existente;
    try {
      return await this.criar(tenantId, entrada);
    } catch (erro) {
      // Outra requisição com a mesma chave gravou primeiro: a transação desta foi desfeita.
      if (!(erro instanceof ChaveIdempotenciaJaUsada)) throw erro;
      return this.pedidoDaChave(tenantId, entrada);
    }
  }

  private async criar(
    tenantId: TenantId,
    entrada: CriarPedidoEntrada,
  ): Promise<Pedido> {
    const conferido = conferirPedido(
      entrada,
      await this.lerContexto(tenantId, entrada),
    );
    const pedido = await this.gravacao.gravar(tenantId, entrada, conferido);
    this.notificador.pedidoRecebido(tenantId, pedido);
    return pedido;
  }

  /**
   * A loja, a zona do Delivery e os produtos do carrinho: leituras indexadas e independentes,
   * feitas juntas (RNF02); a conferência depois segue a ordem da seção 11.10.
   */
  private async lerContexto(
    tenantId: TenantId,
    { entrega, itens }: CriarPedidoEntrada,
  ): Promise<ContextoDoPedido> {
    const [loja, zona, produtos] = await Promise.all([
      this.lojas.obter(tenantId),
      entrega.tipo === 'delivery'
        ? this.zonas.buscarPorLugar(
            tenantId,
            entrega.endereco.cidade,
            entrega.endereco.bairro,
          )
        : null,
      this.cardapio.obterProdutos(
        tenantId,
        itens.map(({ produtoId }) => produtoId),
      ),
    ]);
    return { ...loja, zona, produtos };
  }
}
