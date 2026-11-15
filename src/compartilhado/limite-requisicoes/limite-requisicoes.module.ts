import { Global, Module } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { CONEXAO_REDIS } from '../filas/conexao-redis';
import { TEMPO_LIMITE_CURTO_MS } from '../tempo/com-tempo-limite';
import {
  CONTADOR_REQUISICOES,
  TEMPO_LIMITE_CONTADOR_MS,
} from './contador-requisicoes.porta';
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
    { provide: TEMPO_LIMITE_CONTADOR_MS, useValue: TEMPO_LIMITE_CURTO_MS },
  ],
  exports: [CONTADOR_REQUISICOES, TEMPO_LIMITE_CONTADOR_MS],
})
export class LimiteRequisicoesModule {}
