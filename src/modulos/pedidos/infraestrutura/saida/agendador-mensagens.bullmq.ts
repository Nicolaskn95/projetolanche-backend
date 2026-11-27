import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  FILA_ENVIO_WHATSAPP,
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

const registro = new Logger('AgendadorMensagens');

/**
 * Produtor da fila `envio-whatsapp` (seção 11.24): o job `mensagem-status` com só os
 * identificadores (o texto é montado no consumidor) e o `jobId` do pedido e status, que o BullMQ
 * não repete. Não lança e não segura a resposta: Redis fora ou lento vira log de erro com a loja e
 * o número do pedido (RNF04, RNF13).
 */
@Injectable()
export class AgendadorMensagensBullmq implements AgendadorMensagens {
  constructor(@InjectQueue(FILA_ENVIO_WHATSAPP) private readonly fila: Queue) {}

  async agendarMensagemStatus(
    tenantId: TenantId,
    pedidoId: string,
    status: StatusPedido,
    numeroPedido: number,
  ): Promise<void> {
    try {
      await comTempoLimite(
        this.fila.add(
          JOBS_ENVIO_WHATSAPP.mensagemStatus,
          { tenantId, pedidoId, status },
          {
            ...OPCOES_JOB_ENVIO_WHATSAPP,
            jobId: idJobMensagemStatus(pedidoId, status),
          },
        ),
        TEMPO_LIMITE_CURTO_MS,
      );
    } catch (erro) {
      registro.error(
        `Falha ao agendar a mensagem do pedido ${numeroPedido} da loja ${tenantId}: ${(erro as Error).message}`,
      );
    }
  }
}
