import { InjectQueue, Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { ConsumidorComVarredura } from '../../../../compartilhado/filas/fechar-worker';
import {
  FILA_VENCIMENTO_ASSINATURAS,
  INTERVALO_VARREDURA_ASSINATURAS_MS,
  JOBS_VENCIMENTO_ASSINATURAS,
  OPCOES_PADRAO_JOB,
} from '../../../../compartilhado/filas/filas';
import { VarrerAssinaturas } from '../../aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';

const registro = new Logger('ConsumidorVencimentoAssinaturas');

/** Identifica o job repetido da varredura: registrar de novo não cria um segundo. */
const AGENDA_VARREDURA = {
  id: 'varredura-assinaturas',
  intervaloMs: INTERVALO_VARREDURA_ASSINATURAS_MS,
  nomeJob: JOBS_VENCIMENTO_ASSINATURAS.varrerAssinaturas,
  opcoes: OPCOES_PADRAO_JOB,
  registro,
  assunto: 'das assinaturas',
};

/**
 * Consumidor da fila `vencimento-assinaturas` (RF32; seção 11.37): processa a varredura repetida
 * `varrer-assinaturas` a cada 15 minutos. Por ora só cria as assinaturas que faltam (B46).
 */
@Processor(FILA_VENCIMENTO_ASSINATURAS)
export class ConsumidorVencimentoAssinaturas extends ConsumidorComVarredura {
  constructor(
    private readonly varrerAssinaturas: VarrerAssinaturas,
    @InjectQueue(FILA_VENCIMENTO_ASSINATURAS) fila: Queue,
  ) {
    super(fila, AGENDA_VARREDURA);
  }

  async process(job: Job): Promise<void> {
    if (job.name === JOBS_VENCIMENTO_ASSINATURAS.varrerAssinaturas) {
      await this.varrerAssinaturas.executar();
    }
  }
}
