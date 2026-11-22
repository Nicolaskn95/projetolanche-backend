import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  FILA_WEBHOOKS_PIX,
  JOBS_WEBHOOKS_PIX,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { FilaNotificacoesPix } from '../../aplicacao/portas/fila-notificacoes-pix.porta';
import type { NotificacaoDePagamento } from '../../aplicacao/portas/pagamentos-pix.porta';

/**
 * Produtor da fila `webhooks-pix` (seção 11.20). Redis fora ou lento lança depois do tempo limite
 * curto, e o webhook responde ERRO_INTERNO para o provedor repetir a notificação (seção 11.17).
 */
@Injectable()
export class FilaNotificacoesPixBullmq implements FilaNotificacoesPix {
  constructor(@InjectQueue(FILA_WEBHOOKS_PIX) private readonly fila: Queue) {}

  async enfileirar(notificacao: NotificacaoDePagamento): Promise<void> {
    await comTempoLimite(
      this.fila.add(JOBS_WEBHOOKS_PIX.notificacaoPagamento, notificacao),
      TEMPO_LIMITE_CURTO_MS,
    );
  }
}
