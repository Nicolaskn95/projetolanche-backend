import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { Job } from 'bullmq';

import {
  fecharWorker,
  type WorkerFechavel,
} from '../../../../compartilhado/filas/fechar-worker';
import {
  ehUltimaTentativa,
  FILA_ESTORNOS_PIX,
} from '../../../../compartilhado/filas/filas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  EstornarPagamentoPix,
  type ResultadoEstornoPix,
} from '../../aplicacao/casos-de-uso/estornar-pagamento-pix.caso-de-uso';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import { comCampos } from '../../../../compartilhado/observabilidade/campos-registro';

/** Espera pela conexão com o Redis no desligamento. */
const LIMITE_CONEXAO_MS = 1000;

const registro = new Logger('ConsumidorEstornosPix');

/** Dados do job `estornar-pagamento` (seção 11.20). */
export interface DadosEstorno {
  readonly tenantId: TenantId;
  readonly pagamentoId: string;
}

/** RNF13: a loja e o número do pedido, nunca token nem Copia e Cola. */
function registrarFalhaDoEstorno(resultado: ResultadoEstornoPix): void {
  if (resultado.tipo !== 'falhou') return;
  registro.error(
    comCampos(
      'Estorno do PIX não realizado: o lojista deve devolver o valor pela conta dele no provedor.',
      { tenantId: resultado.tenantId, numeroPedido: resultado.numeroPedido },
    ),
  );
}

/**
 * Consumidor da fila `estornos-pix` (seção 11.19). Provedor fora ou estorno recusado lançam, e o
 * BullMQ repete o job (6 tentativas, RNF02); na última falha, o evento `failed` marca o pagamento
 * `estorno_falhou`.
 */
@Processor(FILA_ESTORNOS_PIX)
export class ConsumidorEstornosPix
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  /** O worker só existe depois que o BullModule o registra, no início da aplicação. */
  private workerIniciado: WorkerFechavel | undefined;

  constructor(private readonly estornar: EstornarPagamentoPix) {
    super();
  }

  async process(job: Job<DadosEstorno>): Promise<void> {
    const { tenantId, pagamentoId } = job.data;
    registrarFalhaDoEstorno(
      await this.estornar.executar(tenantId, pagamentoId),
    );
  }

  /** Nunca lança: uma exceção num ouvinte de evento derrubaria o worker. */
  @OnWorkerEvent('failed')
  async aoFalhar(
    job: Job<DadosEstorno> | undefined,
    erroDoJob: Error,
  ): Promise<void> {
    if (job === undefined) return;
    if (!ehUltimaTentativa(job.attemptsMade, job.opts.attempts ?? 1)) return;
    registrarErro(
      registro,
      'Estorno do PIX falhou em todas as tentativas.',
      erroDoJob,
      { tenantId: job.data.tenantId, fila: job.queueName, job: job.name },
    );
    try {
      const { tenantId, pagamentoId } = job.data;
      registrarFalhaDoEstorno(
        await this.estornar.registrarFalha(tenantId, pagamentoId),
      );
    } catch (erro) {
      registrarErro(
        registro,
        'Falha ao marcar o estorno como não realizado.',
        erro,
        { tenantId: job.data.tenantId, fila: job.queueName, job: job.name },
      );
    }
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  /** Antes do fechamento sem força que o BullModule faz, que trava com o Redis fora do ar. */
  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
