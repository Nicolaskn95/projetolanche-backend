import { Redis } from 'ioredis';

import { lerInfoRedis, type InfoRedis } from './redis-info';

/** Prefixo e nome da fila de WhatsApp (src/compartilhado/filas). Nenhum envio pode sair: a fila so pode acumular. */
const FILA = 'bull:envio-whatsapp';

export interface EstadoFila {
  esperando: number;
  atrasados: number;
  falhos: number;
  concluidos: number;
}

export interface SondaRedis {
  info(): Promise<InfoRedis>;
  fila(): Promise<EstadoFila>;
  fechar(): Promise<void>;
}

export function conectarSondaRedis(url: string): SondaRedis {
  const redis = new Redis(url, { maxRetriesPerRequest: 2 });
  return {
    info: async () =>
      lerInfoRedis(
        `${await redis.info('clients')}${await redis.info('memory')}${await redis.info('stats')}`,
      ),
    fila: async () => ({
      esperando: await redis.llen(`${FILA}:wait`),
      atrasados: await redis.zcard(`${FILA}:delayed`),
      falhos: await redis.zcard(`${FILA}:failed`),
      concluidos: await redis.zcard(`${FILA}:completed`),
    }),
    fechar: async () => {
      await redis.quit();
    },
  };
}
