import { Module } from '@nestjs/common';

import { TEMPO_LIMITE_CURTO_MS } from '../../compartilhado/tempo/com-tempo-limite';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import { ConsultarSaude } from './aplicacao/casos-de-uso/consultar-saude.caso-de-uso';
import {
  VERIFICADOR_MONGODB,
  VERIFICADOR_REDIS,
  type VerificadorComponente,
} from './aplicacao/portas/verificador-componente.porta';
import { SaudeControlador } from './infraestrutura/entrada/saude.controlador';
import { VerificadorMongodb } from './infraestrutura/saida/verificador-componente.mongodb';
import { VerificadorRedis } from './infraestrutura/saida/verificador-componente.redis';

@Module({
  controllers: [SaudeControlador],
  providers: [
    { provide: VERIFICADOR_MONGODB, useClass: VerificadorMongodb },
    { provide: VERIFICADOR_REDIS, useClass: VerificadorRedis },
    {
      provide: ConsultarSaude,
      inject: [VERIFICADOR_MONGODB, VERIFICADOR_REDIS, RELOGIO],
      useFactory: (
        mongodb: VerificadorComponente,
        redis: VerificadorComponente,
        relogio: Relogio,
      ) =>
        new ConsultarSaude({ mongodb, redis }, relogio, TEMPO_LIMITE_CURTO_MS),
    },
  ],
})
export class SaudeModule {}
