import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { adicionarJob } from '../../../../compartilhado/filas/adicionar-job';
import {
  atrasoAte,
  FILA_CANCELAMENTO_AUTOMATICO,
  idJobCancelamentoAutomatico,
  JOBS_CANCELAMENTO_AUTOMATICO,
  OPCOES_PADRAO_JOB,
} from '../../../../compartilhado/filas/filas';
import {
  RELOGIO,
  type Relogio,
} from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AgendadorCancelamento } from '../../aplicacao/portas/agendador-cancelamento.porta';
import type { DadosCancelamentoAutomatico } from '../entrada/consumidor-cancelamento-automatico';

const registro = new Logger('AgendadorCancelamento');

/**
 * Produtor da fila `cancelamento-automatico` (B70): o job `cancelar-por-falta-de-resposta` com o
 * `jobId` do pedido, que o BullMQ não repete, e o atraso até o limite de aceite. 5 tentativas, a
 * partir de 10 s (o padrão). Não lança e não segura a resposta (RNF02, RNF13).
 */
@Injectable()
export class AgendadorCancelamentoBullmq implements AgendadorCancelamento {
  constructor(
    @InjectQueue(FILA_CANCELAMENTO_AUTOMATICO)
    private readonly fila: Queue<DadosCancelamentoAutomatico>,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  agendarCancelamento(
    tenantId: TenantId,
    pedidoId: string,
    limiteAceiteEm: Date,
    numeroPedido: number,
  ): Promise<void> {
    return adicionarJob(
      registro,
      this.fila,
      JOBS_CANCELAMENTO_AUTOMATICO.cancelarPorFaltaDeResposta,
      { tenantId, pedidoId },
      {
        ...OPCOES_PADRAO_JOB,
        jobId: idJobCancelamentoAutomatico(pedidoId),
        delay: atrasoAte(limiteAceiteEm, this.relogio.agora()),
      },
      { descricao: 'o cancelamento automático', tenantId, numeroPedido },
    );
  }
}
