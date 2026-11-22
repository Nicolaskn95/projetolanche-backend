import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import type { Cifrador } from './cifrador.porta';

const ALGORITMO = 'aes-256-gcm';
const VERSAO = 'v1';
const TAMANHO_CHAVE = 32;
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;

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
    const [versao, iv, tag, conteudo, ...sobra] = cifrado.split('.');
    if (versao !== VERSAO || conteudo === undefined || sobra.length > 0) {
      throw new Error('Texto cifrado inválido.');
    }
    const ivBytes = Buffer.from(iv, 'base64url');
    const tagBytes = Buffer.from(tag, 'base64url');
    if (ivBytes.length !== TAMANHO_IV || tagBytes.length !== TAMANHO_TAG) {
      throw new Error('Texto cifrado inválido.');
    }
    const decifra = createDecipheriv(ALGORITMO, this.chave, ivBytes);
    decifra.setAuthTag(tagBytes);
    return Buffer.concat([
      decifra.update(Buffer.from(conteudo, 'base64url')),
      decifra.final(),
    ]).toString('utf8');
  }
}
