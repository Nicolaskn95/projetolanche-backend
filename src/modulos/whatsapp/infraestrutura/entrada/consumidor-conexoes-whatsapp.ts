import { InjectQueue, OnWorkerEvent, Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { ConsumidorComVarredura } from '../../../../compartilhado/filas/fechar-worker';
import {
  FILA_CONEXOES_WHATSAPP,
  INTERVALO_VARREDURA_WHATSAPP_MS,
  JOBS_CONEXOES_WHATSAPP,
  OPCOES_PADRAO_JOB,
} from '../../../../compartilhado/filas/filas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { avisarFalhaDeJobWebhook } from '../../../../compartilhado/observabilidade/alertas-ativos';
import { AtualizarConexaoWhatsapp } from '../../aplicacao/casos-de-uso/atualizar-conexao-whatsapp.caso-de-uso';
import { NotificarQrCodeWhatsapp } from '../../aplicacao/casos-de-uso/notificar-qr-code-whatsapp.caso-de-uso';
import { VarrerConexoesWhatsapp } from '../../aplicacao/casos-de-uso/varrer-conexoes-whatsapp.caso-de-uso';

const registro = new Logger('ConsumidorConexoesWhatsapp');

/** Identifica o job repetido da varredura: registrar de novo não cria um segundo. */
const AGENDA_VARREDURA = {
  id: 'varredura-conexoes-whatsapp',
  intervaloMs: INTERVALO_VARREDURA_WHATSAPP_MS,
  nomeJob: JOBS_CONEXOES_WHATSAPP.varrerConexoes,
  opcoes: OPCOES_PADRAO_JOB,
  registro,
  assunto: 'das conexões do WhatsApp',
};

/** Dados do job `atualizar-conexao` (seção 11.26). */
export interface DadosAtualizarConexao {
  readonly tenantId: TenantId;
}

/** Dados do job `qr-code` (seção 11.26). */
export interface DadosQrCode {
  readonly tenantId: TenantId;
  readonly codigoQr: string;
}

/**
 * Consumidor da fila `conexoes-whatsapp` (RF30, RNF02; seções 11.23 e 11.26): processa
 * `atualizar-conexao`, `qr-code` e a varredura repetida `varrer-conexoes` a cada 5 minutos.
 */
@Processor(FILA_CONEXOES_WHATSAPP)
export class ConsumidorConexoesWhatsapp extends ConsumidorComVarredura {
  constructor(
    private readonly atualizarConexao: AtualizarConexaoWhatsapp,
    private readonly notificarQrCode: NotificarQrCodeWhatsapp,
    private readonly varrerConexoes: VarrerConexoesWhatsapp,
    @InjectQueue(FILA_CONEXOES_WHATSAPP) fila: Queue,
  ) {
    super(fila, AGENDA_VARREDURA);
  }

  async process(
    job: Job<DadosAtualizarConexao | DadosQrCode | undefined>,
  ): Promise<void> {
    if (job.name === JOBS_CONEXOES_WHATSAPP.varrerConexoes) {
      await this.varrerConexoes.executar();
    } else if (job.name === JOBS_CONEXOES_WHATSAPP.atualizarConexao) {
      const { tenantId } = job.data as DadosAtualizarConexao;
      await this.atualizarConexao.executar(tenantId);
    } else if (job.name === JOBS_CONEXOES_WHATSAPP.qrCode) {
      const { tenantId, codigoQr } = job.data as DadosQrCode;
      await this.notificarQrCode.executar(tenantId, codigoQr);
    }
  }

  /** Nunca lança: uma exceção num ouvinte de evento derrubaria o worker. */
  @OnWorkerEvent('failed')
  aoFalhar(job: Job | undefined, erro: Error): void {
    avisarFalhaDeJobWebhook(
      registro,
      job,
      JOBS_CONEXOES_WHATSAPP.atualizarConexao,
      erro,
    );
  }
}
