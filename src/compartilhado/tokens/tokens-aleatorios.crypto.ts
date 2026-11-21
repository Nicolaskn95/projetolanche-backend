import { randomBytes } from 'node:crypto';

import type { TokensAleatorios } from './tokens-aleatorios.porta';

const BYTES_TOKEN = 32;

/** 32 bytes aleatórios do `crypto` em base64url, sem preenchimento: 43 caracteres. */
export class TokensAleatoriosCrypto implements TokensAleatorios {
  gerar(): string {
    return randomBytes(BYTES_TOKEN).toString('base64url');
  }
}
