import type { PedidoPublico } from '../../../../contratos';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import { clienteNaoPodeCancelar } from '../../dominio/erros-pedido';
import {
  cancelamentoPeloCliente,
  comMudanca,
  type MudancaDeStatus,
} from '../../dominio/mudanca-status';
import type { Pedido } from '../../dominio/pedido';
import { comPagamento } from '../pagamento-do-pedido';
import { pedidoDoAcompanhamento } from '../pedido-do-acompanhamento';
import { pedidoPublicoDe } from '../pedido-publico';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** Uma das duas atualizações condicionais não valeu: a transação é desfeita (seção 11.18). */
class CancelamentoNaoAplicado extends Error {}

/**
 * O cliente cancela o pedido (RF19), só antes da confirmação, pela mudança de status atômica da
 * seção 11.11 do ARQUITETURA.md: se a loja mudou o pedido entre a leitura e a gravação, nada é
 * gravado e a resposta é TRANSICAO_STATUS_INVALIDA. Em `aguardando_pagamento` com PIX, o
 * pagamento `pendente` passa a `cancelado` na mesma transação (seção 11.18); pagamento aprovado no
 * mesmo instante desfaz tudo, com a mesma resposta. O aviso sai uma vez, depois da gravação.
 */
export class CancelarPedidoCliente {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly notificador: NotificadorPedidos,
    private readonly pagamentos: Pick<
      PagamentosPix,
      'buscarPorPedido' | 'mudarSituacao'
    >,
    private readonly unidade: UnidadeTrabalho,
  ) {}

  async executar(
    slug: string,
    tokenAcompanhamento: string,
  ): Promise<PedidoPublico> {
    const { tenantId, pedido } = await pedidoDoAcompanhamento(
      this.resolucao,
      this.pedidos,
      slug,
      tokenAcompanhamento,
    );
    const mudanca = cancelamentoPeloCliente(pedido, this.relogio.agora());
    await this.gravar(tenantId, pedido, mudanca);
    const cancelado = comMudanca(pedido, mudanca);
    const { pagamento } = await comPagamento(
      this.pagamentos,
      tenantId,
      cancelado,
    );
    this.notificador.pedidoAtualizado(tenantId, cancelado, pagamento);
    return pedidoPublicoDe(cancelado, pagamento);
  }

  private async gravar(
    tenantId: TenantId,
    pedido: Pedido,
    mudanca: MudancaDeStatus,
  ): Promise<void> {
    try {
      await this.unidade.executar(async () => {
        if (!(await this.pedidos.mudarStatus(tenantId, pedido.id, mudanca))) {
          throw new CancelamentoNaoAplicado();
        }
        if (this.aguardaPix(pedido))
          await this.cancelarPagamento(tenantId, pedido, mudanca.registro.em);
      });
    } catch (erro) {
      if (erro instanceof CancelamentoNaoAplicado)
        throw clienteNaoPodeCancelar();
      throw erro;
    }
  }

  private aguardaPix({ formaPagamento, status }: Pedido): boolean {
    return formaPagamento === 'pix' && status === 'aguardando_pagamento';
  }

  private async cancelarPagamento(
    tenantId: TenantId,
    pedido: Pedido,
    em: Date,
  ): Promise<void> {
    const pagamento = await this.pagamentos.buscarPorPedido(
      tenantId,
      pedido.id,
    );
    const cancelou =
      pagamento !== null &&
      (await this.pagamentos.mudarSituacao(tenantId, pagamento.id, {
        de: 'pendente',
        para: 'cancelado',
        em,
      }));
    if (!cancelou) throw new CancelamentoNaoAplicado();
  }
}
