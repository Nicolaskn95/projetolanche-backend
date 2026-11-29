import type { PedidoPainel } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { EntregadoresParaPedido } from '../../../entregadores/aplicacao/portas/entregadores-para-pedido.porta';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import {
  entregadorInativo,
  entregadorNaoEncontrado,
} from '../../dominio/erros-pedido';
import {
  avancoPeloLojista,
  type DestinoAvanco,
  type MudancaDeStatus,
} from '../../dominio/mudanca-status';
import type { MudancaNoPainel } from '../mudanca-no-painel';

/**
 * O lojista avança o pedido (RF09). Os tempos estimados são lidos da loja agora, para a previsão
 * gravada na confirmação não mudar se a loja mudar o tempo depois (RF17, E2-2). No despacho, o
 * entregador ativo da loja é copiado para o pedido na mesma gravação do status (RF28, seção 11.25);
 * ele só é consultado depois das conferências do pedido e da transição.
 */
export class AvancarStatusPedido {
  constructor(
    private readonly lojas: Pick<LojasParaPedido, 'obter'>,
    private readonly mudanca: MudancaNoPainel,
    private readonly entregadores: EntregadoresParaPedido,
  ) {}

  async executar(
    tenantId: TenantId,
    pedidoId: string,
    destino: DestinoAvanco,
    entregadorId: string | null = null,
  ): Promise<PedidoPainel> {
    const tempos = await this.lojas.obter(tenantId);
    return this.mudanca.mudar(tenantId, pedidoId, async (pedido, em) => {
      const mudanca = avancoPeloLojista(pedido, destino, em, tempos);
      if (entregadorId === null) return mudanca;
      return this.comEntregador(tenantId, mudanca, entregadorId);
    });
  }

  private async comEntregador(
    tenantId: TenantId,
    mudanca: MudancaDeStatus,
    entregadorId: string,
  ): Promise<MudancaDeStatus> {
    const entregador = await this.entregadores.obter(tenantId, entregadorId);
    if (entregador === 'nao_encontrado') throw entregadorNaoEncontrado();
    if (entregador === 'inativo') throw entregadorInativo();
    const { id, nome, whatsapp } = entregador;
    return {
      ...mudanca,
      campos: {
        ...mudanca.campos,
        entregador: { entregadorId: id, nome, whatsapp },
      },
    };
  }
}
