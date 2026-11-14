import { createHash, randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import type {
  TokenRenovacaoGerado,
  TokensRenovacao,
} from '../../aplicacao/portas/tokens-renovacao.porta';

const BYTES_TOKEN = 32;

/** 32 bytes aleatórios em base64url; no banco, o SHA-256 em hexadecimal. */
@Injectable()
export class TokensRenovacaoCrypto implements TokensRenovacao {
  gerar(): TokenRenovacaoGerado {
    const token = randomBytes(BYTES_TOKEN).toString('base64url');
    return { token, hash: this.hashDe(token) };
  }

  hashDe(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
