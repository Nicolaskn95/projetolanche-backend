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
import { OPCOES_PADRAO_JOB } from './filas';

/**
 * Conexões com o Redis: a configuração raiz do BullMQ, com as novas tentativas de todo job (as
 * filas são registradas pelos módulos, com os nomes de filas.ts) e a conexão compartilhada
 * CONEXAO_REDIS.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) => ({
        connection: { url: configuracao.redisUrl },
        defaultJobOptions: OPCOES_PADRAO_JOB,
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
