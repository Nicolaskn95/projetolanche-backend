import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  FILA_ENVIO_WHATSAPP,
  idJobMensagemEntregador,
  idJobMensagemEntregadorCancelamento,
  idJobMensagemStatus,
  JOBS_ENVIO_WHATSAPP,
  OPCOES_JOB_ENVIO_WHATSAPP,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { StatusPedido } from '../../../../contratos';
import type { AgendadorMensagens } from '../../aplicacao/portas/agendador-mensagens.porta';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';

const registro = new Logger('AgendadorMensagens');

/**
 * Produtor da fila `envio-whatsapp` (seções 11.24 e 11.25): os jobs `mensagem-status` e
 * `mensagem-entregador` com só os identificadores (o texto é montado no consumidor) e o `jobId` do pedido e status, que o BullMQ
 * não repete. Não lança e não segura a resposta: Redis fora ou lento vira log de erro com a loja e
 * o número do pedido (RNF04, RNF13).
 */
@Injectable()
export class AgendadorMensagensBullmq implements AgendadorMensagens {
  constructor(@InjectQueue(FILA_ENVIO_WHATSAPP) private readonly fila: Queue) {}

  agendarMensagemStatus(
    tenantId: TenantId,
    pedidoId: string,
    status: StatusPedido,
    numeroPedido: number,
  ): Promise<void> {
    return this.agendar(
      JOBS_ENVIO_WHATSAPP.mensagemStatus,
      { tenantId, pedidoId, status },
      idJobMensagemStatus(pedidoId, status),
      numeroPedido,
    );
  }

  agendarMensagemEntregador(
    tenantId: TenantId,
    pedidoId: string,
    numeroPedido: number,
  ): Promise<void> {
    return this.agendar(
      JOBS_ENVIO_WHATSAPP.mensagemEntregador,
      { tenantId, pedidoId },
      idJobMensagemEntregador(pedidoId),
      numeroPedido,
    );
  }

  agendarMensagemEntregadorCancelamento(
    tenantId: TenantId,
    pedidoId: string,
    numeroPedido: number,
  ): Promise<void> {
    return this.agendar(
      JOBS_ENVIO_WHATSAPP.mensagemEntregadorCancelamento,
      { tenantId, pedidoId },
      idJobMensagemEntregadorCancelamento(pedidoId),
      numeroPedido,
    );
  }

  private async agendar(
    nome: string,
    dados: Readonly<Record<string, string>> & { readonly tenantId: TenantId },
    jobId: string,
    numeroPedido: number,
  ): Promise<void> {
    try {
      await comTempoLimite(
        this.fila.add(nome, dados, { ...OPCOES_JOB_ENVIO_WHATSAPP, jobId }),
        TEMPO_LIMITE_CURTO_MS,
      );
    } catch (erro) {
      registrarErro(registro, 'Falha ao agendar a mensagem do pedido.', erro, {
        tenantId: dados.tenantId,
        numeroPedido,
        fila: FILA_ENVIO_WHATSAPP,
        job: nome,
      });
    }
  }
}
