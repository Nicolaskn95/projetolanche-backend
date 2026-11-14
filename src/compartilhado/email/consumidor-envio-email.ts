import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import type { Job } from 'bullmq';

import { FILA_ENVIO_EMAIL } from '../filas/filas';
import { ENVIO_EMAIL, type EnvioEmail } from './envio-email.porta';
import type { DadosJobEmail } from './fila-email.porta';

/**
 * Consumidor da fila `envio-email`: todo job leva a mensagem pronta, então o envio é o mesmo
 * para qualquer job. Se o envio falhar, o erro devolve o job à fila para nova tentativa.
 */
@Processor(FILA_ENVIO_EMAIL)
export class ConsumidorEnvioEmail extends WorkerHost {
  constructor(@Inject(ENVIO_EMAIL) private readonly envioEmail: EnvioEmail) {
    super();
  }

  process(job: Job<DadosJobEmail>): Promise<void> {
    return this.envioEmail.enviar(job.data.mensagem);
  }
}
