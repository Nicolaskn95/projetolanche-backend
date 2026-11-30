import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import { FILA_ENVIO_EMAIL, OPCOES_JOB_ENVIO_EMAIL } from '../filas/filas';
import { ENVIO_EMAIL } from './envio-email.porta';
import { EnvioEmailSmtp } from './envio-email.smtp';
import { FilaEmailBullmq } from './fila-email.bullmq';
import { FILA_EMAIL } from './fila-email.porta';

/**
 * Fila `envio-email`: o produtor (porta FILA_EMAIL) e o envio por SMTP (porta ENVIO_EMAIL), os dois
 * exportados. O ConsumidorEnvioEmail é registrado por quem fornece a MONTAGEM_EMAIL (autenticacao).
 */
@Module({
  imports: [
    BullModule.registerQueue({
      name: FILA_ENVIO_EMAIL,
      defaultJobOptions: OPCOES_JOB_ENVIO_EMAIL,
    }),
  ],
  providers: [
    {
      provide: ENVIO_EMAIL,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new EnvioEmailSmtp(configuracao.smtp, configuracao.emailRemetente),
    },
    { provide: FILA_EMAIL, useClass: FilaEmailBullmq },
  ],
  exports: [FILA_EMAIL, ENVIO_EMAIL],
})
export class EmailModule {}
