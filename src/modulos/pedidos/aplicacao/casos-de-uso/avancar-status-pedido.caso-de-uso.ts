import type { PedidoPainel } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import {
  avancoPeloLojista,
  type DestinoAvanco,
} from '../../dominio/mudanca-status';
import { fabricaErro } from '../../../../compartilhado/erros/erro-aplicacao';
import type { MudancaNoPainel } from '../mudanca-no-painel';

const entregadorNaoEncontrado = fabricaErro(
  'ENTREGADOR_NAO_ENCONTRADO',
  'Entregador não encontrado.',
);

/**
 * O lojista avança o pedido (RF09). Os tempos estimados são lidos da loja agora, para a previsão
 * gravada na confirmação não mudar se a loja mudar o tempo depois (RF17, E2-2). Até B35 não há
 * entregador cadastrado (B34): `entregadorId` diferente de `null` é ENTREGADOR_NAO_ENCONTRADO, depois
 * das conferências do pedido e da transição (seção 11.25).
 */
export class AvancarStatusPedido {
  constructor(
    private readonly lojas: LojasParaPedido,
    private readonly mudanca: MudancaNoPainel,
  ) {}

  async executar(
    tenantId: TenantId,
    pedidoId: string,
    destino: DestinoAvanco,
    entregadorId: string | null = null,
  ): Promise<PedidoPainel> {
    const tempos = await this.lojas.obter(tenantId);
    return this.mudanca.mudar(tenantId, pedidoId, (pedido, em) => {
      const mudanca = avancoPeloLojista(pedido, destino, em, tempos);
      if (entregadorId !== null) throw entregadorNaoEncontrado();
      return mudanca;
    });
  }
}
