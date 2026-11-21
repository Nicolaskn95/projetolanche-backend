import { TokensAleatoriosCrypto } from '../../../../src/compartilhado/tokens/tokens-aleatorios.crypto';

describe('TokensAleatoriosCrypto', () => {
  const adaptador = new TokensAleatoriosCrypto();

  it('gera 32 bytes aleatórios em base64url, sem preenchimento (43 caracteres)', () => {
    const token = adaptador.gerar();

    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('nunca repete o token', () => {
    expect(adaptador.gerar()).not.toBe(adaptador.gerar());
  });
});
