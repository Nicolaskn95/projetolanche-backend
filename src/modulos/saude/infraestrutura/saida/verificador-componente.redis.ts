import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { CONEXAO_REDIS } from '../../../../compartilhado/filas/conexao-redis';
import type { VerificadorComponente } from '../../aplicacao/portas/verificador-componente.porta';

/** Verifica o Redis com o comando `PING`, pela conexão compartilhada da aplicação. */
@Injectable()
export class VerificadorRedis implements VerificadorComponente {
  constructor(@Inject(CONEXAO_REDIS) private readonly redis: Redis) {}

  async verificar(): Promise<void> {
    await this.redis.ping();
  }
}
