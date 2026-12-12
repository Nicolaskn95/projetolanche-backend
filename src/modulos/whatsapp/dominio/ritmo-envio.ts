import { randomInt } from 'node:crypto';

/**
 * Ritmo dos envios de cada loja (RNF04): reduz o risco de banimento do número. O intervalo vai do
 * início de um envio ao início do próximo e o "digitando" entra antes do texto; somados, os textos
 * de uma loja saem com 3 a 8 s entre eles.
 */
export const INTERVALO_ENVIO_MS = { minimo: 5_000, maximo: 6_000 } as const;

/** Quanto o cliente vê "digitando..." antes de o texto chegar. */
export const DIGITANDO_MS = { minimo: 1_000, maximo: 3_000 } as const;

export interface Faixa {
  readonly minimo: number;
  readonly maximo: number;
}

/** Sorteia um inteiro da faixa, com os dois extremos. */
export type Sorteio = (faixa: Faixa) => number;

export const sortear: Sorteio = ({ minimo, maximo }) =>
  randomInt(minimo, maximo + 1);
