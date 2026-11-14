import { Global, Module } from '@nestjs/common';

import { CONFIGURACAO, lerConfiguracao } from './configuracao';

/** Lê e valida as variáveis de ambiente uma única vez; com erro, a aplicação não sobe. */
@Global()
@Module({
  providers: [
    { provide: CONFIGURACAO, useFactory: () => lerConfiguracao(process.env) },
  ],
  exports: [CONFIGURACAO],
})
export class ConfiguracaoModule {}
