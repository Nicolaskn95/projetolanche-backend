import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  FILA_WEBHOOKS_ASSINATURA,
  JOBS_WEBHOOKS_ASSINATURA,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { NotificacaoAssinatura } from '../../aplicacao/portas/cobranca-assinatura.porta';
import type { FilaNotificacoesAssinatura } from '../../aplicacao/portas/fila-notificacoes-assinatura.porta';

/**
 * Produtor da fila `webhooks-assinatura` (seção 11.41). Redis fora ou lento lança depois do tempo
 * limite curto, e o webhook responde ERRO_INTERNO para o Mercado Pago repetir a notificação.
 */
@Injectable()
export class FilaNotificacoesAssinaturaBullmq implements FilaNotificacoesAssinatura {
  constructor(
    @InjectQueue(FILA_WEBHOOKS_ASSINATURA) private readonly fila: Queue,
  ) {}

  async enfileirar({ tipo, idExterno }: NotificacaoAssinatura): Promise<void> {
    await comTempoLimite(
      this.fila.add(JOBS_WEBHOOKS_ASSINATURA.notificacaoAssinatura, {
        tipo,
        idExterno,
      }),
      TEMPO_LIMITE_CURTO_MS,
    );
  }
}
