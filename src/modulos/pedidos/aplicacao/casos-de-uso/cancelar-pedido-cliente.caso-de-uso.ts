import type { PedidoPublico } from '../../../../contratos';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { clienteNaoPodeCancelar } from '../../dominio/erros-pedido';
import {
  cancelamentoPeloCliente,
  comMudanca,
  type MudancaDeStatus,
} from '../../dominio/mudanca-status';
import type { Pedido } from '../../dominio/pedido';
import {
  EncerramentoNaoAplicado,
  gravarEncerramento,
  type CuponsDoEncerramento,
  type PagamentosDoEncerramento,
  type ResultadoEncerramento,
} from '../gravacao-do-encerramento';
import { comPagamento } from '../pagamento-do-pedido';
import { pedidoDoAcompanhamento } from '../pedido-do-acompanhamento';
import { pedidoPublicoDe } from '../pedido-publico';
import { agendarMensagemDaMudanca } from '../mensagem-ao-cliente';
import type { AgendadorMensagens } from '../portas/agendador-mensagens.porta';
import type { AgendadorPix } from '../portas/agendador-pix.porta';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * O cliente cancela o pedido (RF19), só antes da confirmação, pela mudança de status atômica da
 * seção 11.11 do ARQUITETURA.md: se a loja mudou o pedido entre a leitura e a gravação, nada é
 * gravado e a resposta é TRANSICAO_STATUS_INVALIDA. Em `aguardando_pagamento` com PIX, o
 * pagamento `pendente` passa a `cancelado` na mesma transação (seção 11.18); em `novo` com PIX
 * pago, passa a `estorno_pendente` e o estorno é agendado (seção 5.4, seção 11.19); pagamento que
 * mudou no mesmo instante desfaz tudo, com a mesma resposta. O pagamento cancelado agenda a
 * reconsulta no provedor (E3-7 b, seção 11.18), para estornar um pagamento aprovado com outro valor. O aviso sai uma vez, depois da gravação.
 */
export class CancelarPedidoCliente {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly notificador: NotificadorPedidos,
    private readonly pagamentos: PagamentosDoEncerramento,
    private readonly unidade: UnidadeTrabalho,
    private readonly agendador: Pick<
      AgendadorPix,
      'agendarEstorno' | 'agendarReconsulta'
    >,
    private readonly mensagens: AgendadorMensagens,
    private readonly cupons: CuponsDoEncerramento,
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
    const { estornar, cancelado: pagamentoCancelado } = await this.gravar(
      tenantId,
      pedido,
      mudanca,
    );
    if (estornar !== null) {
      await this.agendador.agendarEstorno(tenantId, estornar, pedido.numero);
    }
    if (pagamentoCancelado !== null) {
      await this.agendador.agendarReconsulta(
        tenantId,
        pagamentoCancelado.provedor,
        pagamentoCancelado.idExterno,
        pagamentoCancelado.id,
        pedido.numero,
      );
    }
    const cancelado = comMudanca(pedido, mudanca);
    const { pagamento } = await comPagamento(
      this.pagamentos,
      tenantId,
      cancelado,
    );
    this.notificador.pedidoAtualizado(tenantId, cancelado, pagamento);
    await agendarMensagemDaMudanca(
      this.mensagens,
      tenantId,
      pedido,
      mudanca.registro.status,
    );
    return pedidoPublicoDe(cancelado, pagamento);
  }

  private async gravar(
    tenantId: TenantId,
    pedido: Pedido,
    mudanca: MudancaDeStatus,
  ): Promise<ResultadoEncerramento> {
    try {
      return await gravarEncerramento(
        this.unidade,
        this.pedidos,
        this.pagamentos,
        this.cupons,
        tenantId,
        pedido,
        mudanca,
      );
    } catch (erro) {
      if (erro instanceof EncerramentoNaoAplicado)
        throw clienteNaoPodeCancelar();
      throw erro;
    }
  }
}
