import type { Logger } from '@nestjs/common';

import { ehUltimaTentativa } from '../filas/filas';
import type { Alertador } from './alertador';
import { registrarErro } from './registrar-erro';

/** Alertador ligado na subida (como o serviço de erros); `null` = desligado. */
let alertador: Alertador | null = null;

export function ligarAlertador(novo: Alertador | null): void {
  alertador = novo;
}

/** Os controladores de webhook chamam ao recusar assinatura ou token inválido. Nunca lança. */
export function avisarRecusaDeWebhook(): void {
  void alertador?.registrarRecusaWebhook().catch(() => undefined);
}

/** O que o aviso lê do `Job` do BullMQ. */
export interface JobEsgotavel {
  readonly queueName: string;
  readonly name: string;
  readonly attemptsMade: number;
  readonly opts: { readonly attempts?: number };
}

/** Job de webhook (filas webhooks-pix, webhooks-assinatura, conexoes-whatsapp) falhou. */
export function avisarFalhaDeJobWebhook(
  registro: Logger,
  job: JobEsgotavel | undefined,
  nomeDoJobDeWebhook: string,
  erro: Error,
): void {
  if (job?.name !== nomeDoJobDeWebhook) return;
  const { attempts = 1 } = job.opts;
  if (!ehUltimaTentativa(job.attemptsMade, attempts)) return;
  registrarErro(
    registro,
    'Job de webhook falhou em todas as tentativas.',
    erro,
    {
      fila: job.queueName,
      job: job.name,
    },
  );
  void alertador?.avisarWebhookEsgotado(job.queueName).catch(() => undefined);
}
