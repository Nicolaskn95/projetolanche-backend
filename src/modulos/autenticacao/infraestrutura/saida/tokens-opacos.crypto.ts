import { createHash } from 'node:crypto';

import type { TokensAleatorios } from '../../../../compartilhado/tokens/tokens-aleatorios.porta';
import type {
  TokenOpacoGerado,
  TokensOpacos,
} from '../../aplicacao/portas/tokens-opacos.porta';

/**
 * O texto aleatório vem de `compartilhado/tokens/` (32 bytes em base64url); no banco, o SHA-256
 * em hexadecimal.
 */
export class TokensOpacosCrypto implements TokensOpacos {
  constructor(private readonly aleatorios: TokensAleatorios) {}

  gerar(): TokenOpacoGerado {
    const token = this.aleatorios.gerar();
    return { token, hash: this.hashDe(token) };
  }

  hashDe(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
