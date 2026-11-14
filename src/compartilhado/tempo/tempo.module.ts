import { Global, Module } from '@nestjs/common';

import { RELOGIO } from './relogio.porta';
import { RelogioSistema } from './relogio.sistema';

@Global()
@Module({
  providers: [{ provide: RELOGIO, useClass: RelogioSistema }],
  exports: [RELOGIO],
})
export class TempoModule {}
