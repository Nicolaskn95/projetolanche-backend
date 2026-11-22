import { randomBytes } from 'node:crypto';

import { CifradorAesGcm } from '../../../../src/compartilhado/criptografia/cifrador.aes-gcm';

const chave = () => randomBytes(32).toString('base64');

describe('CifradorAesGcm (RNF08)', () => {
  it('decifra o que cifrou', () => {
    const cifrador = new CifradorAesGcm(chave());

    expect(cifrador.decifrar(cifrador.cifrar('APP_USR-token ção'))).toBe(
      'APP_USR-token ção',
    );
  });

  it('cifra o texto vazio e decifra de volta', () => {
    const cifrador = new CifradorAesGcm(chave());

    expect(cifrador.decifrar(cifrador.cifrar(''))).toBe('');
  });

  it('grava no formato v1.<iv>.<tag>.<cifrado> em base64url, sem o texto puro', () => {
    const texto = 'segredo-bem-reconhecivel';
    const partes = new CifradorAesGcm(chave()).cifrar(texto).split('.');

    expect(partes).toHaveLength(4);
    expect(partes[0]).toBe('v1');
    expect(partes.slice(1).every((p) => /^[A-Za-z0-9_-]*$/.test(p))).toBe(true);
    expect(Buffer.from(partes[1], 'base64url')).toHaveLength(12);
    expect(Buffer.from(partes[2], 'base64url')).toHaveLength(16);
    expect(partes.join('')).not.toContain(texto);
  });

  it('duas cifras do mesmo texto são diferentes', () => {
    const cifrador = new CifradorAesGcm(chave());

    expect(cifrador.cifrar('igual')).not.toBe(cifrador.cifrar('igual'));
  });

  it.each([1, 2, 3])('recusa texto adulterado na parte %i', (indice) => {
    const cifrador = new CifradorAesGcm(chave());
    const partes = cifrador.cifrar('valor').split('.');
    const bytes = Buffer.from(partes[indice], 'base64url');
    bytes[0] ^= 1;
    partes[indice] = bytes.toString('base64url');

    expect(() => cifrador.decifrar(partes.join('.'))).toThrow();
  });

  it('recusa o texto cifrado com outra chave', () => {
    const cifrado = new CifradorAesGcm(chave()).cifrar('valor');

    expect(() => new CifradorAesGcm(chave()).decifrar(cifrado)).toThrow();
  });

  it.each(['', 'v1.a.b', 'v2.a.b.c', 'v1.a.b.c.d', 'texto puro'])(
    'recusa o formato inválido %j',
    (texto) => {
      expect(() => new CifradorAesGcm(chave()).decifrar(texto)).toThrow(
        'Texto cifrado inválido.',
      );
    },
  );

  it.each([
    ['versão desconhecida', (p: string[]) => [`v2`, ...p.slice(1)]],
    ['parte a mais', (p: string[]) => [...p, 'x']],
    ['IV truncado', (p: string[]) => [p[0], p[1].slice(0, -2), p[2], p[3]]],
    ['tag truncada', (p: string[]) => [p[0], p[1], p[2].slice(0, -2), p[3]]],
  ])('recusa com o aviso de formato: %s', (_caso, alterar) => {
    const cifrador = new CifradorAesGcm(chave());
    const partes = cifrador.cifrar('valor').split('.');

    expect(() => cifrador.decifrar(alterar(partes).join('.'))).toThrow(
      'Texto cifrado inválido.',
    );
  });

  it('recusa chave que não tem 32 bytes', () => {
    expect(
      () => new CifradorAesGcm(randomBytes(16).toString('base64')),
    ).toThrow('32 bytes');
  });
});
