import { InjectQueue, Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { ConsumidorComVarredura } from '../../../../compartilhado/filas/fechar-worker';
import {
  FILA_CANCELAMENTO_AUTOMATICO,
  INTERVALO_VARREDURA_PEDIDOS_NOVOS_MS,
  JOBS_CANCELAMENTO_AUTOMATICO,
  OPCOES_PADRAO_JOB,
} from '../../../../compartilhado/filas/filas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { CancelarPorFaltaDeResposta } from '../../aplicacao/casos-de-uso/cancelar-por-falta-de-resposta.caso-de-uso';
import { VarrerPedidosNovos } from '../../aplicacao/casos-de-uso/varrer-pedidos-novos.caso-de-uso';

/** Identifica o job repetido: registrar de novo não cria um segundo. */
const AGENDA_VARREDURA = {
  id: 'varredura-pedidos-novos',
  intervaloMs: INTERVALO_VARREDURA_PEDIDOS_NOVOS_MS,
  nomeJob: JOBS_CANCELAMENTO_AUTOMATICO.varrerPedidosNovos,
  opcoes: OPCOES_PADRAO_JOB,
  registro: new Logger('ConsumidorCancelamentoAutomatico'),
  assunto: 'dos pedidos novos com o prazo de aceite vencido',
};

/** Dados do job `cancelar-por-falta-de-resposta` (B70). */
export interface DadosCancelamentoAutomatico {
  readonly tenantId: TenantId;
  readonly pedidoId: string;
}

/**
 * Consumidor da fila `cancelamento-automatico` (RF37, B70): o job `cancelar-por-falta-de-resposta`
 * de cada pedido e a varredura `varrer-pedidos-novos`, repetida a cada 1 minuto. Erro inesperado
 * lança, e o BullMQ repete o job (RNF02).
 */
@Processor(FILA_CANCELAMENTO_AUTOMATICO)
export class ConsumidorCancelamentoAutomatico extends ConsumidorComVarredura {
  constructor(
    private readonly cancelar: CancelarPorFaltaDeResposta,
    private readonly varrer: VarrerPedidosNovos,
    @InjectQueue(FILA_CANCELAMENTO_AUTOMATICO) fila: Queue,
  ) {
    super(fila, AGENDA_VARREDURA);
  }

  async process(
    job: Job<DadosCancelamentoAutomatico | undefined>,
  ): Promise<void> {
    if (job.name === JOBS_CANCELAMENTO_AUTOMATICO.varrerPedidosNovos) {
      await this.varrer.executar();
    } else if (
      job.name === JOBS_CANCELAMENTO_AUTOMATICO.cancelarPorFaltaDeResposta
    ) {
      const { tenantId, pedidoId } = job.data as DadosCancelamentoAutomatico;
      await this.cancelar.executar(tenantId, pedidoId);
    }
  }
}
