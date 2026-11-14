import { Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

/** Token da conexão Redis compartilhada (verificação de saúde e, depois, limite de requisições). */
export const CONEXAO_REDIS = Symbol('CONEXAO_REDIS');

const registro = new Logger('ConexaoRedis');

/**
 * Cria a conexão Redis da aplicação. Com o Redis fora do ar, cada comando desiste após uma nova
 * tentativa, em vez de ficar na fila esperando a reconexão. As filas do BullMQ usam conexões
 * próprias, criadas pelo BullModule.
 */
export function criarConexaoRedis(url: string): Redis {
  const redis = new Redis(url, { maxRetriesPerRequest: 1 });
  redis.on('error', (erro: Error) =>
    registro.warn(`Falha na conexão com o Redis: ${erro.message}`),
  );
  return redis;
}
