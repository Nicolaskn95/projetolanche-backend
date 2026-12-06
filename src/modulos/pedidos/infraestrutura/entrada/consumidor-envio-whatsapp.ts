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
  FILA_ENVIO_WHATSAPP,
  JOBS_ENVIO_WHATSAPP,
} from '../../../../compartilhado/filas/filas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { StatusPedido } from '../../../../contratos';
import { EnviarMensagemEntregador } from '../../aplicacao/casos-de-uso/enviar-mensagem-entregador.caso-de-uso';
import { EnviarMensagemEntregadorCancelamento } from '../../aplicacao/casos-de-uso/enviar-mensagem-entregador-cancelamento.caso-de-uso';
import {
  EnviarMensagemStatus,
  type ResultadoMensagemStatus,
} from '../../aplicacao/casos-de-uso/enviar-mensagem-status.caso-de-uso';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import { comCampos } from '../../../../compartilhado/observabilidade/campos-registro';

/** Espera pela conexão com o Redis no desligamento. */
const LIMITE_CONEXAO_MS = 1000;

const registro = new Logger('ConsumidorEnvioWhatsapp');

/** Dados do job `mensagem-status` (seção 11.24): só identificadores. */
export interface DadosMensagemStatus {
  readonly tenantId: TenantId;
  readonly pedidoId: string;
  readonly status: StatusPedido;
}

/** Dados do job `mensagem-entregador` (seção 11.25): só identificadores. */
export interface DadosMensagemEntregador {
  readonly tenantId: TenantId;
  readonly pedidoId: string;
}

/** A Evolution API não respondeu: o job falha e o BullMQ o repete (RNF02, RNF04). */
export class EnvioIndisponivel extends Error {
  constructor(
    readonly tenantId: TenantId,
    readonly numeroPedido: number,
  ) {
    super('O WhatsApp não está disponível para enviar a mensagem.');
  }
}

/** RNF13: a loja e o número do pedido, nunca texto, telefone, link nem token. */
function registrarResultado(
  tenantId: TenantId,
  { decisao, numeroPedido }: ResultadoMensagemStatus,
): void {
  if (decisao === 'informar') {
    registro.log(
      comCampos('Mensagem não enviada: WhatsApp sem conexão.', {
        tenantId,
        numeroPedido,
      }),
    );
  } else if (decisao === 'avisar') {
    registro.warn(
      comCampos('Mensagem não enviada: número sem WhatsApp.', {
        tenantId,
        numeroPedido,
      }),
    );
  } else if (decisao === 'repetir') {
    throw new EnvioIndisponivel(tenantId, numeroPedido);
  }
}

/**
 * Consumidor da fila `envio-whatsapp` (seção 11.26): o job `mensagem-status` envia o texto do
 * status ao cliente e `mensagem-entregador` o despacho ao motoboy. Evolution API fora lança, e o BullMQ repete o job (5 tentativas, RNF02); na
 * última falha, o evento `failed` grava o log de erro.
 */
@Processor(FILA_ENVIO_WHATSAPP)
export class ConsumidorEnvioWhatsapp
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  /** O worker só existe depois que o BullModule o registra, no início da aplicação. */
  private workerIniciado: WorkerFechavel | undefined;

  constructor(
    private readonly enviarStatus: EnviarMensagemStatus,
    private readonly enviarEntregador: EnviarMensagemEntregador,
    private readonly enviarEntregadorCancelamento: EnviarMensagemEntregadorCancelamento,
  ) {
    super();
  }

  async process(
    job: Job<DadosMensagemStatus | DadosMensagemEntregador>,
  ): Promise<void> {
    const resultado = await this.enviar(job);
    if (resultado !== null) registrarResultado(job.data.tenantId, resultado);
  }

  private enviar(
    job: Job<DadosMensagemStatus | DadosMensagemEntregador>,
  ): Promise<ResultadoMensagemStatus | null> {
    const { tenantId, pedidoId } = job.data;
    if (job.name === JOBS_ENVIO_WHATSAPP.mensagemEntregador) {
      return this.enviarEntregador.executar(tenantId, pedidoId);
    }
    if (job.name === JOBS_ENVIO_WHATSAPP.mensagemEntregadorCancelamento) {
      return this.enviarEntregadorCancelamento.executar(tenantId, pedidoId);
    }
    if (job.name === JOBS_ENVIO_WHATSAPP.mensagemStatus) {
      const { status } = job.data as DadosMensagemStatus;
      return this.enviarStatus.executar(tenantId, pedidoId, status);
    }
    return Promise.resolve(null);
  }

  /** Nunca lança: uma exceção num ouvinte de evento derrubaria o worker. */
  @OnWorkerEvent('failed')
  aoFalhar(
    job: Job<DadosMensagemStatus | DadosMensagemEntregador> | undefined,
    erro: Error,
  ): void {
    if (job === undefined) return;
    if (!ehUltimaTentativa(job.attemptsMade, job.opts.attempts ?? 1)) return;
    registrarErro(
      registro,
      'Mensagem não enviada após todas as tentativas.',
      erro,
      {
        tenantId: job.data.tenantId,
        ...(erro instanceof EnvioIndisponivel && {
          numeroPedido: erro.numeroPedido,
        }),
        fila: job.queueName,
        job: job.name,
      },
    );
  }

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  /** Antes do fechamento sem força que o BullModule faz, que trava com o Redis fora do ar. */
  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, LIMITE_CONEXAO_MS);
  }
}
