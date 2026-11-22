/**
 * Criptografia reversível dos segredos gravados no banco, como os tokens OAuth dos lojistas
 * (RNF08). O texto cifrado é opaco para quem o guarda.
 */
export interface Cifrador {
  cifrar(texto: string): string;
  /** Texto adulterado, em formato inválido ou cifrado com outra chave: lança erro. */
  decifrar(cifrado: string): string;
}

export const CIFRADOR = Symbol('CIFRADOR');
