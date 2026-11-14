import type { JobEnvioEmail } from '../filas/filas';
import type { TenantId } from '../tenant/tenant-id';
import type { MensagemEmail } from './envio-email.porta';

/** Dados do job da fila `envio-email`. `tenantId` é null quando o e-mail não é de uma loja. */
export interface DadosJobEmail {
  readonly tenantId: TenantId | null;
  readonly mensagem: MensagemEmail;
}

/** Põe o e-mail na fila `envio-email` (RNF02); o envio, com novas tentativas, vem depois. */
export interface FilaEmail {
  enfileirar(job: JobEnvioEmail, dados: DadosJobEmail): Promise<void>;
}

export const FILA_EMAIL = Symbol('FILA_EMAIL');
