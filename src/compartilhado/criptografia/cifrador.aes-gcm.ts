import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import type { Cifrador } from './cifrador.porta';

const ALGORITMO = 'aes-256-gcm';
const VERSAO = 'v1';
const TAMANHO_CHAVE = 32;
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;

const textoInvalido = () => new Error('Texto cifrado inválido.');

/**
 * AES-256-GCM do `crypto` do Node (RNF08). Texto gravado: `v1.<iv>.<tag>.<cifrado>`, cada parte em
 * base64url; o IV é novo a cada cifra, então o mesmo texto nunca gera o mesmo resultado.
 */
export class CifradorAesGcm implements Cifrador {
  private readonly chave: Buffer;

  constructor(chaveBase64: string) {
    this.chave = Buffer.from(chaveBase64, 'base64');
    if (this.chave.length !== TAMANHO_CHAVE) {
      throw new Error('A chave de criptografia precisa ter 32 bytes.');
    }
  }

  cifrar(texto: string): string {
    const iv = randomBytes(TAMANHO_IV);
    const cifra = createCipheriv(ALGORITMO, this.chave, iv);
    const cifrado = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
    return [VERSAO, iv, cifra.getAuthTag(), cifrado]
      .map((parte) =>
        typeof parte === 'string' ? parte : parte.toString('base64url'),
      )
      .join('.');
  }

  decifrar(cifrado: string): string {
    const partes = cifrado.split('.');
    if (partes.length !== 4 || partes[0] !== VERSAO) throw textoInvalido();
    const [iv, tag, conteudo] = partes
      .slice(1)
      .map((parte) => Buffer.from(parte, 'base64url'));
    if (iv.length !== TAMANHO_IV || tag.length !== TAMANHO_TAG) {
      throw textoInvalido();
    }
    const decifra = createDecipheriv(ALGORITMO, this.chave, iv);
    decifra.setAuthTag(tag);
    return Buffer.concat([decifra.update(conteudo), decifra.final()]).toString(
      'utf8',
    );
  }
}
