import { createHash } from 'node:crypto';

import { TokensRenovacaoCrypto } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/tokens-renovacao.crypto';

describe('TokensRenovacaoCrypto', () => {
  const adaptador = new TokensRenovacaoCrypto();

  it('gera 32 bytes aleatórios em base64url e o SHA-256 em hexadecimal', () => {
    const { token, hash } = adaptador.gerar();

    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
  });

  it('nunca repete o token', () => {
    expect(adaptador.gerar().token).not.toBe(adaptador.gerar().token);
  });
});
