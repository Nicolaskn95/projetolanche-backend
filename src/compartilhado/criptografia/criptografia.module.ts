import { Global, Module } from '@nestjs/common';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import { CifradorAesGcm } from './cifrador.aes-gcm';
import { CIFRADOR } from './cifrador.porta';

/** Global, como o TokensModule: os módulos que guardam segredos (lojas, pagamentos) usam a porta. */
@Global()
@Module({
  providers: [
    {
      provide: CIFRADOR,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new CifradorAesGcm(configuracao.criptografiaChaveCredenciais),
    },
  ],
  exports: [CIFRADOR],
})
export class CriptografiaModule {}
