import { Global, Module } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { CONEXAO_REDIS } from '../filas/conexao-redis';
import { CONTADOR_REQUISICOES } from './contador-requisicoes.porta';
import { ContadorRequisicoesRedis } from './contador-requisicoes.redis';

/** Global para que a guarda do limite, aplicada pelo decorador Rota, ache o contador em qualquer módulo. */
@Global()
@Module({
  providers: [
    {
      provide: CONTADOR_REQUISICOES,
      inject: [CONEXAO_REDIS],
      useFactory: (redis: Redis) => new ContadorRequisicoesRedis(redis),
    },
  ],
  exports: [CONTADOR_REQUISICOES],
})
export class LimiteRequisicoesModule {}
