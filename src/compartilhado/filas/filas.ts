import type { DefaultJobOptions } from 'bullmq';

/**
 * Nomes das filas do BullMQ e dos seus jobs, em um único lugar (ARQUITETURA.md, seção 7.3).
 * Minúsculas com hífen: o BullMQ não aceita `:` no nome da fila.
 */
export const FILA_ENVIO_EMAIL = 'envio-email';

export const JOBS_ENVIO_EMAIL = {
  redefinicaoSenha: 'redefinicao-senha',
} as const;

export type JobEnvioEmail =
  (typeof JOBS_ENVIO_EMAIL)[keyof typeof JOBS_ENVIO_EMAIL];

/** Filas do PIX (etapa 3, seção 11.20 do ARQUITETURA.md). */
export const FILA_WEBHOOKS_PIX = 'webhooks-pix';
export const FILA_EXPIRACAO_PIX = 'expiracao-pix';
export const FILA_ESTORNOS_PIX = 'estornos-pix';

/**
 * Decide, no evento de falha do BullMQ, se o job esgotou as tentativas: `attemptsMade` já conta a
 * tentativa que acabou de falhar e `attempts` é o total permitido (seção 2.7 do back-end).
 */
export function ehUltimaTentativa(
  tentativasFeitas: number,
  tentativasPermitidas: number,
): boolean {
  return tentativasFeitas >= tentativasPermitidas;
}

/**
 * Todo job tem novas tentativas com intervalo crescente (RNF02): 5 tentativas, esperando
 * 10 s, 20 s, 40 s e 80 s entre elas. Os números são suposição (seção 12).
 */
export const OPCOES_PADRAO_JOB: DefaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: 1000,
};
