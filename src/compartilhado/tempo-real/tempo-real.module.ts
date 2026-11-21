import { Module } from '@nestjs/common';

import { CanalPainelSocketio } from './canal-painel.socketio';
import { EMISSOR_TEMPO_REAL } from './emissor-tempo-real.porta';
import { EmissorTempoRealSocketio } from './emissor-tempo-real.socketio';

/**
 * Tempo real (ARQUITETURA-BACKEND.md, seção 2.6): o canal `/painel` e a porta EmissorTempoReal.
 * O servidor em si é configurado pelo AdaptadorSocketIo, em configurarAplicacao.
 */
@Module({
  providers: [
    CanalPainelSocketio,
    EmissorTempoRealSocketio,
    { provide: EMISSOR_TEMPO_REAL, useExisting: EmissorTempoRealSocketio },
  ],
  exports: [EMISSOR_TEMPO_REAL],
})
export class TempoRealModule {}
