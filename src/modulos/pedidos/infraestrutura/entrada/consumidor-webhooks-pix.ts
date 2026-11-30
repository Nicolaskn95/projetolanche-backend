import { Processor } from '@nestjs/bullmq';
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
  FILA_WEBHOOKS_PIX,
  JOBS_WEBHOOKS_PIX,
} from '../../../../compartilhado/filas/filas';
import type { NotificacaoDePagamento } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import {
  ProcessarNotificacaoPagamentoPix,
  type ResultadoNotificacao,
} from '../../aplicacao/casos-de-uso/processar-notificacao-pagamento-pix.caso-de-uso';
import { ConsumidorWebhook } from '../../../../compartilhado/filas/consumidor-webhook';
import { comCampos } from '../../../../compartilhado/observabilidade/campos-registro';

/** Espera pela conexão com o Redis no desligamento. */
const LIMITE_CONEXAO_MS = 1000;

const registro = new Logger('ConsumidorWebhooksPix');

/** Registra o que pede registro; o resto passou sem novidade (RNF13: sem corpo, token ou Copia e Cola). */
function registrar(
  resultado: ResultadoNotificacao,
  { provedor, idExterno }: NotificacaoDePagamento,
): void {
  if (resultado.tipo === 'cobranca_sem_pedido') {
    registro.warn(
      `Notificação de pagamento sem pedido: ${provedor} ${idExterno}.`,
    );
  } else if (resultado.tipo === 'sem_credenciais') {
    registro.error(
      comCampos(
        'Pagamento não consultado: loja sem conexão ou com as credenciais recusadas.',
        { tenantId: resultado.tenantId, numeroPedido: resultado.numeroPedido },
      ),
    );
  } else if (resultado.tipo === 'valor_divergente') {
    registro.error(
      comCampos(
        `Pagamento não confirmado: o provedor aprovou um valor diferente do cobrado (cobrado ${resultado.valorCobrado}, recebido ${resultado.valorRecebido}).`,
        { tenantId: resultado.tenantId, numeroPedido: resultado.numeroPedido },
      ),
    );
  } else if (
    resultado.tipo === 'estorno_agendado' &&
    resultado.divergencia !== undefined
  ) {
    const d = resultado.divergencia;
    registro.error(
      comCampos(
        `Pagamento aprovado com valor diferente do cobrado (cobrado ${d.valorCobrado}, recebido ${d.valorRecebido}): estorno inteiro agendado.`,
        { tenantId: d.tenantId, numeroPedido: d.numeroPedido },
      ),
    );
  }
}

/**
 * Consumidor da fila `webhooks-pix` (seção 11.20). Provedor fora lança: o BullMQ repete o job
 * (RNF02). Credenciais recusadas e valor diferente só vão para o log, sem repetir.
 */
@Processor(FILA_WEBHOOKS_PIX)
export class ConsumidorWebhooksPix
  extends ConsumidorWebhook
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  protected readonly jobDoWebhook = JOBS_WEBHOOKS_PIX.notificacaoPagamento;
  /** O worker só existe depois que o BullModule o registra, no início da aplicação. */
  private workerIniciado: WorkerFechavel | undefined;

  constructor(private readonly processar: ProcessarNotificacaoPagamentoPix) {
    super();
  }

  async process(job: Job<NotificacaoDePagamento>): Promise<void> {
    registrar(await this.processar.executar(job.data), job.data);
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  /** Antes do fechamento sem força que o BullModule faz, que trava com o Redis fora do ar. */
  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
