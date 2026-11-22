import type { PedidoPainel } from '../../../contratos';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  pedidoNaoEncontrado,
  transicaoInvalida,
} from '../dominio/erros-pedido';
import { comMudanca, type MudancaDeStatus } from '../dominio/mudanca-status';
import type { Pedido } from '../dominio/pedido';
import { comPagamento, type LeituraPagamentos } from './pagamento-do-pedido';
import { pedidoPainelDe } from './pedido-painel';
import type { NotificadorPedidos } from './portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/** Monta a mudança a partir do pedido lido e do instante, pela máquina de estados do domínio. */
export type MontarMudanca = (pedido: Pedido, em: Date) => MudancaDeStatus;

/**
 * Mudança de status pelo lojista (ARQUITETURA.md, seção 11.11): lê o pedido da loja, confere a
 * transição no domínio e grava com atualização condicional ao status lido. Se outra requisição mudou
 * o pedido no meio, nada é gravado e a resposta é TRANSICAO_STATUS_INVALIDA com o status de agora;
 * por isso dois avanços simultâneos deixam um só registro no histórico. O aviso sai depois da gravação.
 */
export class MudancaNoPainel {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly notificador: NotificadorPedidos,
    private readonly pagamentos: LeituraPagamentos,
  ) {}

  async mudar(
    tenantId: TenantId,
    pedidoId: string,
    montar: MontarMudanca,
  ): Promise<PedidoPainel> {
    const pedido = await this.daLoja(tenantId, pedidoId);
    const mudanca = montar(pedido, this.relogio.agora());
    if (!(await this.pedidos.mudarStatus(tenantId, pedidoId, mudanca))) {
      throw transicaoInvalida((await this.daLoja(tenantId, pedidoId)).status);
    }
    const mudado = comMudanca(pedido, mudanca);
    const { pagamento } = await comPagamento(this.pagamentos, tenantId, mudado);
    this.notificador.pedidoAtualizado(tenantId, mudado, pagamento);
    return pedidoPainelDe(mudado, pagamento);
  }

  /** Pedido de outra loja ou inexistente: PEDIDO_NAO_ENCONTRADO (RNF14). */
  private async daLoja(tenantId: TenantId, pedidoId: string): Promise<Pedido> {
    const pedido = await this.pedidos.buscar(tenantId, pedidoId);
    if (pedido === null) throw pedidoNaoEncontrado();
    return pedido;
  }
}
