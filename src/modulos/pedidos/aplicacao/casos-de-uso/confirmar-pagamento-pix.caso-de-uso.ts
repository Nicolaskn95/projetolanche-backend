import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type { PagamentoPix } from '../../../pagamentos/dominio/pagamento-pix';
import {
  comMudanca,
  confirmacaoDoPagamento,
} from '../../dominio/mudanca-status';
import type { Pedido } from '../../dominio/pedido';
import { agendarCancelamentoAutomatico } from '../agendamento-do-aceite';
import { agendarMensagemDaMudanca } from '../mensagem-ao-cliente';
import type { AgendadorCancelamento } from '../portas/agendador-cancelamento.porta';
import type { AgendadorMensagens } from '../portas/agendador-mensagens.porta';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** Uma das duas atualizações condicionais não valeu: a transação é desfeita (seção 11.17, passo 4). */
class ConfirmacaoNaoAplicada extends Error {}

/**
 * Confirma o pagamento PIX (RF10; seção 11.17, passo 4): numa transação, o pagamento `pendente`
 * passa a `aprovado` e o pedido `aguardando_pagamento` passa a `novo`, as duas por atualização
 * condicional. Se qualquer uma não valer (outra execução já confirmou, ou o cliente cancelou no
 * mesmo instante), desfaz e devolve `false`, sem erro. O aviso só sai depois da transação, e só
 * quando a confirmação aconteceu (RNF10), com o cancelamento automático agendado para o limite de
 * aceite (RF37). Usado pela notificação do webhook e, em B25, pela
 * expiração.
 */
export class ConfirmarPagamentoPix {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly pedidos: Pick<RepositorioPedidos, 'mudarStatus'>,
    private readonly pagamentos: Pick<PagamentosPix, 'mudarSituacao'>,
    private readonly notificador: Pick<
      NotificadorPedidos,
      'pagamentoConfirmado'
    >,
    private readonly relogio: Relogio,
    private readonly mensagens: AgendadorMensagens,
    private readonly lojas: Pick<LojasParaPedido, 'obter'>,
    private readonly cancelamentos: AgendadorCancelamento,
  ) {}

  async executar(
    tenantId: TenantId,
    pagamento: PagamentoPix,
    pedido: Pedido,
  ): Promise<boolean> {
    const em = this.relogio.agora();
    const { prazoAceiteMinutos } = await this.lojas.obter(tenantId);
    const mudanca = confirmacaoDoPagamento(em, prazoAceiteMinutos);
    try {
      await this.unidade.executar(async () => {
        const aprovou = await this.pagamentos.mudarSituacao(
          tenantId,
          pagamento.id,
          { de: 'pendente', para: 'aprovado', em },
        );
        if (!aprovou) throw new ConfirmacaoNaoAplicada();
        if (!(await this.pedidos.mudarStatus(tenantId, pedido.id, mudanca))) {
          throw new ConfirmacaoNaoAplicada();
        }
      });
    } catch (erro) {
      if (erro instanceof ConfirmacaoNaoAplicada) return false;
      throw erro;
    }
    const novo = comMudanca(pedido, mudanca);
    this.notificador.pagamentoConfirmado(tenantId, novo, {
      ...pagamento,
      situacao: 'aprovado',
    });
    await agendarMensagemDaMudanca(this.mensagens, tenantId, pedido, 'novo');
    await agendarCancelamentoAutomatico(this.cancelamentos, tenantId, novo);
    return true;
  }
}
