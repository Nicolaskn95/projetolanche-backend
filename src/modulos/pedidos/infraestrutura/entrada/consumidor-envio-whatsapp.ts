import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Inject,
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { DelayedError, type Job } from 'bullmq';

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
import {
  RELOGIO,
  type Relogio,
} from '../../../../compartilhado/tempo/relogio.porta';
import type { StatusPedido } from '../../../../contratos';
import {
  CADENCIA_ENVIO,
  type CadenciaEnvio,
} from '../../../whatsapp/aplicacao/portas/cadencia-envio.porta';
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

/**
 * Envios ao mesmo tempo, somando todas as lojas: o "digitando" de uma não segura as outras. Dentro
 * de uma loja, quem espaça os envios é a `CadenciaEnvio`.
 */
const ENVIOS_SIMULTANEOS = 10;

/** Atraso aceito sobre o horário reservado; além dele (fila parada, nova tentativa) reserva de novo. */
export const ATRASO_ACEITO_MS = 1000;

const registro = new Logger('ConsumidorEnvioWhatsapp');

/** Horário reservado na cadência da loja (epoch em ms), gravado no job enquanto ele espera. */
interface HorarioReservado {
  readonly envioEm?: number;
}

/** Dados do job `mensagem-status` (seção 11.24): só identificadores. */
export interface DadosMensagemStatus extends HorarioReservado {
  readonly tenantId: TenantId;
  readonly pedidoId: string;
  readonly status: StatusPedido;
}

/** Dados do job `mensagem-entregador` (seção 11.25): só identificadores. */
export interface DadosMensagemEntregador extends HorarioReservado {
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
  } else if (decisao === 'nao_repetir') {
    registro.warn(
      comCampos('Envio sem confirmação: não será repetido.', {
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
 * status ao cliente e `mensagem-entregador` o despacho ao motoboy. Cada job espera o horário da
 * loja antes de enviar (RNF04), sem gastar tentativa. Evolution API fora lança, e o BullMQ repete o job (5 tentativas, RNF02); na
 * última falha, o evento `failed` grava o log de erro.
 */
@Processor(FILA_ENVIO_WHATSAPP, { concurrency: ENVIOS_SIMULTANEOS })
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
    @Inject(CADENCIA_ENVIO) private readonly cadencia: CadenciaEnvio,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {
    super();
  }

  async process(
    job: Job<DadosMensagemStatus | DadosMensagemEntregador>,
    token?: string,
  ): Promise<void> {
    await this.esperarHorario(job, token);
    const resultado = await this.enviar(job);
    if (resultado !== null) registrarResultado(job.data.tenantId, resultado);
  }

  /** Antes do horário da loja, devolve o job à fila até lá; `DelayedError` não conta como falha. */
  private async esperarHorario(
    job: Job<DadosMensagemStatus | DadosMensagemEntregador>,
    token?: string,
  ): Promise<void> {
    const { tenantId, envioEm } = job.data;
    const agora = this.relogio.agora().getTime();
    if (envioEm !== undefined && agora - envioEm <= ATRASO_ACEITO_MS) return;
    const horario = (await this.cadencia.reservar(tenantId)).getTime();
    if (horario <= agora) return;
    await job.updateData({ ...job.data, envioEm: horario });
    await job.moveToDelayed(horario, token);
    throw new DelayedError();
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
