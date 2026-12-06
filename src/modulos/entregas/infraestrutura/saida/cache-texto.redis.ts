import type { Redis } from 'ioredis';

import type { CacheTexto } from './consulta-cep.encadeada';

/** Cache de textos no Redis da aplicação, com validade em segundos (RNF16). */
export class CacheTextoRedis implements CacheTexto {
  constructor(private readonly redis: Redis) {}

  ler(chave: string): Promise<string | null> {
    return this.redis.get(chave);
  }

  async gravar(
    chave: string,
    texto: string,
    validadeSegundos: number,
  ): Promise<void> {
    await this.redis.set(chave, texto, 'EX', validadeSegundos);
  }
}
