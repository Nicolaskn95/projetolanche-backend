import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import {
  fecharWorker,
  type WorkerFechavel,
} from '../../../../compartilhado/filas/fechar-worker';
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

/** Espera pela conexão com o Redis no desligamento. */
const LIMITE_CONEXAO_MS = 1000;

/** Identifica o job repetido: registrar de novo não cria um segundo. */
const ID_AGENDA_VARREDURA = 'varredura-pagamentos-pix';

const registro = new Logger('ConsumidorExpiracaoPix');

/** Dados do job `expirar-pagamento` (seção 11.20). */
export interface DadosExpiracao {
  readonly tenantId: TenantId;
  readonly pagamentoId: string;
}

function registrarExpiracao(resultado: ResultadoExpiracao): void {
  if (resultado.tipo !== 'expirado') return;
  if (resultado.semConsulta) {
    registro.warn(
      `PIX do pedido ${resultado.numeroPedido} da loja ${resultado.tenantId} expirado sem conferir o pagamento: provedor fora ou loja sem credenciais.`,
    );
  }
  if (resultado.valorDivergente !== undefined) {
    const { valorCobrado, valorRecebido } = resultado.valorDivergente;
    registro.error(
      `PIX do pedido ${resultado.numeroPedido} da loja ${resultado.tenantId} expirado: o provedor aprovou um valor diferente do cobrado (cobrado ${valorCobrado}, recebido ${valorRecebido}); reconsulta agendada para estornar.`,
    );
  }
}

/**
 * Consumidor da fila `expiracao-pix` (seção 11.20): o job `expirar-pagamento` de cada pagamento e
 * a varredura `varrer-pagamentos`, repetida a cada 5 minutos (seção 11.18). Erro inesperado
 * lança, e o BullMQ repete o job (RNF02).
 */
@Processor(FILA_EXPIRACAO_PIX)
export class ConsumidorExpiracaoPix
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  /** O worker só existe depois que o BullModule o registra, no início da aplicação. */
  private workerIniciado: WorkerFechavel | undefined;

  constructor(
    private readonly expirar: ExpirarPagamentoPix,
    private readonly varrer: VarrerPagamentosPix,
    @InjectQueue(FILA_EXPIRACAO_PIX) private readonly fila: Queue,
  ) {
    super();
  }

  async process(job: Job<DadosExpiracao | undefined>): Promise<void> {
    if (job.name === JOBS_EXPIRACAO_PIX.varrerPagamentos) {
      await this.varrer.executar();
    } else if (job.name === JOBS_EXPIRACAO_PIX.expirarPagamento) {
      const { tenantId, pagamentoId } = job.data as DadosExpiracao;
      registrarExpiracao(await this.expirar.executar(tenantId, pagamentoId));
    }
  }

  /**
   * Registra a varredura sem esperar: com o Redis fora do ar o comando fica na fila da conexão e
   * vale quando ele volta, sem travar a subida da aplicação.
   */
  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
    this.fila
      .upsertJobScheduler(
        ID_AGENDA_VARREDURA,
        { every: INTERVALO_VARREDURA_PIX_MS },
        {
          name: JOBS_EXPIRACAO_PIX.varrerPagamentos,
          opts: OPCOES_JOB_EXPIRACAO_PIX,
        },
      )
      .catch((erro: Error) => {
        registro.error(
          `Falha ao agendar a varredura dos PIX vencidos: ${erro.message}`,
        );
      });
  }

  /** Antes do fechamento sem força que o BullModule faz, que trava com o Redis fora do ar. */
  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
