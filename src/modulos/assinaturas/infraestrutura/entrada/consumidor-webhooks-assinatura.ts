import { Processor } from '@nestjs/bullmq';
import {
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { Job } from 'bullmq';

import {
  fecharWorker,
  type WorkerFechavel,
} from '../../../../compartilhado/filas/fechar-worker';
import {
  FILA_WEBHOOKS_ASSINATURA,
  JOBS_WEBHOOKS_ASSINATURA,
} from '../../../../compartilhado/filas/filas';
import { ConsumidorWebhook } from '../../../../compartilhado/filas/consumidor-webhook';
import { ProcessarNotificacaoAssinatura } from '../../aplicacao/casos-de-uso/processar-notificacao-assinatura.caso-de-uso';
import type { NotificacaoAssinatura } from '../../aplicacao/portas/cobranca-assinatura.porta';

const LIMITE_CONEXAO_MS = 1000;

const registro = new Logger('ConsumidorWebhooksAssinatura');

/**
 * Consumidor da fila `webhooks-assinatura` (seção 11.41): job `notificacao-assinatura`. Mercado Pago
 * fora lança, e o BullMQ repete o job (RNF02).
 */
@Processor(FILA_WEBHOOKS_ASSINATURA)
export class ConsumidorWebhooksAssinatura
  extends ConsumidorWebhook
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  protected readonly jobDoWebhook =
    JOBS_WEBHOOKS_ASSINATURA.notificacaoAssinatura;
  private workerIniciado: WorkerFechavel | undefined;

  constructor(private readonly processar: ProcessarNotificacaoAssinatura) {
    super();
  }

  process(job: Job<NotificacaoAssinatura>): Promise<void> {
    return this.processar.executar(job.data);
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
