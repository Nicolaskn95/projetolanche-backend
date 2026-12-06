import { Global, Module } from '@nestjs/common';

import { AutenticacaoModule } from './autenticacao.module';

/**
 * Global para a guarda do token e o canal `/painel`, aplicados em qualquer módulo, acharem a
 * sessão do `sid` sem que `compartilhado` conheça o módulo autenticacao (RF39).
 */
@Global()
@Module({
  imports: [AutenticacaoModule],
  exports: [AutenticacaoModule],
})
export class SessaoAtivaModule {}
