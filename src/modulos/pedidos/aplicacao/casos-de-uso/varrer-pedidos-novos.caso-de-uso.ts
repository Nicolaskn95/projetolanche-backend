import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { AgendadorCancelamento } from '../portas/agendador-cancelamento.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** O que a varredura usa: a lista de todas as lojas, o agendador e o relógio. */
export interface PortasDaVarreduraDeNovos {
  readonly pedidos: Pick<RepositorioPedidos, 'listarComAceiteVencido'>;
  readonly agendador: AgendadorCancelamento;
  readonly relogio: Relogio;
}

/**
 * Job `varrer-pedidos-novos` (B70): a proteção que garante o RF37 quando um agendamento se perde
 * (ex: Redis fora na entrada em `novo`). Pede o cancelamento automático de cada pedido `novo` com o
 * limite vencido; o `jobId` do pedido faz o BullMQ ignorar quem já tem job. Cada job leva o
 * `tenantId` do próprio pedido (RNF08).
 */
export class VarrerPedidosNovos {
  constructor(private readonly portas: PortasDaVarreduraDeNovos) {}

  async executar(): Promise<void> {
    const { pedidos, agendador, relogio } = this.portas;
    const vencidos = await pedidos.listarComAceiteVencido(relogio.agora());
    for (const { tenantId, pedidoId, limiteAceiteEm, numero } of vencidos) {
      await agendador.agendarCancelamento(
        tenantId,
        pedidoId,
        limiteAceiteEm,
        numero,
      );
    }
  }
}
