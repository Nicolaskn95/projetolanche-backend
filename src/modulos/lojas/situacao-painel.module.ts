import { Global, Module } from '@nestjs/common';

import { SITUACAO_PAINEL } from '../../compartilhado/autenticacao/situacao-painel.porta';
import { SITUACAO_LOJA } from './aplicacao/portas/situacao-loja.porta';
import { LojasModule } from './lojas.module';

/**
 * Global para a guarda do painel somente leitura, aplicada pelo decorador Rota em qualquer módulo,
 * achar a situação da loja sem que `compartilhado` conheça o módulo lojas (RF33).
 */
@Global()
@Module({
  imports: [LojasModule],
  providers: [{ provide: SITUACAO_PAINEL, useExisting: SITUACAO_LOJA }],
  exports: [SITUACAO_PAINEL],
})
export class SituacaoPainelModule {}
