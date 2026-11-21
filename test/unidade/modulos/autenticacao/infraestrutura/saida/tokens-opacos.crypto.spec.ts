import { createHash } from 'node:crypto';

import { TokensAleatoriosCrypto } from '../../../../../../src/compartilhado/tokens/tokens-aleatorios.crypto';
import { TokensOpacosCrypto } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/tokens-opacos.crypto';

describe('TokensOpacosCrypto', () => {
  const adaptador = new TokensOpacosCrypto(new TokensAleatoriosCrypto());

  it('gera 32 bytes aleatórios em base64url e o SHA-256 em hexadecimal', () => {
    const { token, hash } = adaptador.gerar();

    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
  });

  it('nunca repete o token', () => {
    expect(adaptador.gerar().token).not.toBe(adaptador.gerar().token);
  });

  it('calcula do token recebido no cookie o mesmo hash gravado na geração', () => {
    const { token, hash } = adaptador.gerar();

    expect(adaptador.hashDe(token)).toBe(hash);
    expect(adaptador.hashDe('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
