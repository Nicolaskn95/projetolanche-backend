import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { FILA_ENVIO_EMAIL, type JobEnvioEmail } from '../filas/filas';
import type { DadosJobEmail, FilaEmail } from './fila-email.porta';

/** Produtor da fila `envio-email`; as novas tentativas vêm das opções padrão do FilasModule. */
@Injectable()
export class FilaEmailBullmq implements FilaEmail {
  constructor(@InjectQueue(FILA_ENVIO_EMAIL) private readonly fila: Queue) {}

  async enfileirar(job: JobEnvioEmail, dados: DadosJobEmail): Promise<void> {
    await this.fila.add(job, dados);
  }
}
