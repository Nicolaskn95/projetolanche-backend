import { BullModule } from '@nestjs/bullmq';
import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Redis } from 'ioredis';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import { CONEXAO_REDIS, criarConexaoRedis } from './conexao-redis';

/**
 * Conexões com o Redis: a configuração raiz do BullMQ (as filas são registradas pelos módulos,
 * a partir da etapa 1) e a conexão compartilhada CONEXAO_REDIS.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) => ({
        connection: { url: configuracao.redisUrl },
      }),
    }),
  ],
  providers: [
    {
      provide: CONEXAO_REDIS,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        criarConexaoRedis(configuracao.redisUrl),
    },
  ],
  exports: [CONEXAO_REDIS],
})
export class FilasModule implements OnApplicationShutdown {
  constructor(@Inject(CONEXAO_REDIS) private readonly redis: Redis) {}

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
