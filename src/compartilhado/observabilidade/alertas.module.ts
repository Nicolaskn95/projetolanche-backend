import { Logger, Module } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import { ENVIO_EMAIL, type EnvioEmail } from '../email/envio-email.porta';
import { EmailModule } from '../email/email.module';
import { CONEXAO_REDIS } from '../filas/conexao-redis';
import { RELOGIO, type Relogio } from '../tempo/relogio.porta';
import { Alertador } from './alertador';
import { criarLeitorFilasBullmq } from './leitor-filas.bullmq';
import { INTERVALO_VERIFICACAO_FILAS_MS } from './regras-alertas';
import { ServicoAlertas } from './servico-alertas';

/** Alertas de fila acumulada e de webhook com falha (RNF13, seção 11.44). */
@Module({
  imports: [EmailModule],
  providers: [
    {
      provide: ServicoAlertas,
      inject: [CONFIGURACAO, ENVIO_EMAIL, CONEXAO_REDIS, RELOGIO],
      useFactory: (
        configuracao: Configuracao,
        envio: EnvioEmail,
        redis: Redis,
        relogio: Relogio,
      ) => {
        const leitor = criarLeitorFilasBullmq(redis);
        return new ServicoAlertas(
          new Alertador(
            envio,
            leitor,
            relogio,
            new Logger('Alertas'),
            configuracao.alertaEmailDestino,
          ),
          INTERVALO_VERIFICACAO_FILAS_MS,
          () => leitor.fechar(),
        );
      },
    },
  ],
})
export class AlertasModule {}
