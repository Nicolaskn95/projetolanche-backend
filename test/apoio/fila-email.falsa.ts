import type {
  DadosJobEmail,
  FilaEmail,
} from '../../src/compartilhado/email/fila-email.porta';
import type { JobEnvioEmail } from '../../src/compartilhado/filas/filas';

/** Guarda os jobs enfileirados, sem Redis. */
export class FilaEmailFalsa implements FilaEmail {
  readonly jobs: { job: JobEnvioEmail; dados: DadosJobEmail }[] = [];

  enfileirar(job: JobEnvioEmail, dados: DadosJobEmail): Promise<void> {
    this.jobs.push({ job, dados });
    return Promise.resolve();
  }
}
