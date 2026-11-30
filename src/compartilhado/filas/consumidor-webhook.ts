import { OnWorkerEvent, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { avisarFalhaDeJobWebhook } from '../observabilidade/alertas-ativos';

const registro = new Logger('ConsumidorWebhook');

/** Base dos consumidores de webhook: tentativas esgotadas do job do webhook geram alerta (seção 11.44). */
export abstract class ConsumidorWebhook extends WorkerHost {
  protected abstract readonly jobDoWebhook: string;

  /** Nunca lança: uma exceção num ouvinte de evento derrubaria o worker. */
  @OnWorkerEvent('failed')
  aoFalhar(job: Job | undefined, erro: Error): void {
    avisarFalhaDeJobWebhook(registro, job, this.jobDoWebhook, erro);
  }
}
