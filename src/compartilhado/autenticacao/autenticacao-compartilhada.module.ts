import { Global, Module } from '@nestjs/common';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import { RELOGIO, type Relogio } from '../tempo/relogio.porta';
import { VerificadorTokenAcessoJwt } from './verificador-token-acesso.jwt';
import { VERIFICADOR_TOKEN_ACESSO } from './verificador-token-acesso.porta';

/** Global para que a GuardaTokenAcesso, aplicada pelo decorador Rota, ache o verificador em qualquer módulo. */
@Global()
@Module({
  providers: [
    {
      provide: VERIFICADOR_TOKEN_ACESSO,
      inject: [CONFIGURACAO, RELOGIO],
      useFactory: (configuracao: Configuracao, relogio: Relogio) =>
        new VerificadorTokenAcessoJwt(configuracao.jwtSegredo, relogio),
    },
  ],
  exports: [VERIFICADOR_TOKEN_ACESSO],
})
export class AutenticacaoCompartilhadaModule {}
