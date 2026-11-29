import { InjectQueue, Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { ConsumidorComVarredura } from '../../../../compartilhado/filas/fechar-worker';
import {
  FILA_EXPIRACAO_PIX,
  INTERVALO_VARREDURA_PIX_MS,
  JOBS_EXPIRACAO_PIX,
  OPCOES_JOB_EXPIRACAO_PIX,
} from '../../../../compartilhado/filas/filas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  ExpirarPagamentoPix,
  type ResultadoExpiracao,
} from '../../aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import { VarrerPagamentosPix } from '../../aplicacao/casos-de-uso/varrer-pagamentos-pix.caso-de-uso';
import { comCampos } from '../../../../compartilhado/observabilidade/campos-registro';

const registro = new Logger('ConsumidorExpiracaoPix');

/** Identifica o job repetido: registrar de novo não cria um segundo. */
const AGENDA_VARREDURA = {
  id: 'varredura-pagamentos-pix',
  intervaloMs: INTERVALO_VARREDURA_PIX_MS,
  nomeJob: JOBS_EXPIRACAO_PIX.varrerPagamentos,
  opcoes: OPCOES_JOB_EXPIRACAO_PIX,
  registro,
  assunto: 'dos PIX vencidos',
};

/** Dados do job `expirar-pagamento` (seção 11.20). */
export interface DadosExpiracao {
  readonly tenantId: TenantId;
  readonly pagamentoId: string;
}

function registrarExpiracao(resultado: ResultadoExpiracao): void {
  if (resultado.tipo !== 'expirado') return;
  if (resultado.semConsulta) {
    registro.warn(
      comCampos(
        'PIX expirado sem conferir o pagamento: provedor fora ou loja sem credenciais.',
        { tenantId: resultado.tenantId, numeroPedido: resultado.numeroPedido },
      ),
    );
  }
  if (resultado.valorDivergente !== undefined) {
    const { valorCobrado, valorRecebido } = resultado.valorDivergente;
    registro.error(
      comCampos(
        `PIX expirado: o provedor aprovou um valor diferente do cobrado (cobrado ${valorCobrado}, recebido ${valorRecebido}); reconsulta agendada para estornar.`,
        { tenantId: resultado.tenantId, numeroPedido: resultado.numeroPedido },
      ),
    );
  }
}

/**
 * Consumidor da fila `expiracao-pix` (seção 11.20): o job `expirar-pagamento` de cada pagamento e
 * a varredura `varrer-pagamentos`, repetida a cada 5 minutos (seção 11.18). Erro inesperado
 * lança, e o BullMQ repete o job (RNF02).
 */
@Processor(FILA_EXPIRACAO_PIX)
export class ConsumidorExpiracaoPix extends ConsumidorComVarredura {
  constructor(
    private readonly expirar: ExpirarPagamentoPix,
    private readonly varrer: VarrerPagamentosPix,
    @InjectQueue(FILA_EXPIRACAO_PIX) fila: Queue,
  ) {
    super(fila, AGENDA_VARREDURA);
  }

  async process(job: Job<DadosExpiracao | undefined>): Promise<void> {
    if (job.name === JOBS_EXPIRACAO_PIX.varrerPagamentos) {
      await this.varrer.executar();
    } else if (job.name === JOBS_EXPIRACAO_PIX.expirarPagamento) {
      const { tenantId, pagamentoId } = job.data as DadosExpiracao;
      registrarExpiracao(await this.expirar.executar(tenantId, pagamentoId));
    }
  }
}
