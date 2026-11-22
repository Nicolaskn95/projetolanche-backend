import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  atrasoAte,
  FILA_EXPIRACAO_PIX,
  idJobExpiracao,
  JOBS_EXPIRACAO_PIX,
  OPCOES_JOB_EXPIRACAO_PIX,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import {
  RELOGIO,
  type Relogio,
} from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AgendadorPix } from '../../aplicacao/portas/agendador-pix.porta';

const registro = new Logger('AgendadorPix');

/**
 * Produtor da fila `expiracao-pix` (seção 11.20): o job com atraso até a validade e o `jobId`
 * `expirar-<pagamentoId>`, que o BullMQ não repete. Não lança e não segura a resposta: Redis fora ou
 * lento vira log de erro com a loja e o número do pedido (RNF02, RNF13).
 */
@Injectable()
export class AgendadorPixBullmq implements AgendadorPix {
  constructor(
    @InjectQueue(FILA_EXPIRACAO_PIX) private readonly fila: Queue,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async agendarExpiracao(
    tenantId: TenantId,
    pagamentoId: string,
    expiraEm: Date,
    numeroPedido: number,
  ): Promise<void> {
    try {
      await comTempoLimite(
        this.fila.add(
          JOBS_EXPIRACAO_PIX.expirarPagamento,
          { tenantId, pagamentoId },
          {
            ...OPCOES_JOB_EXPIRACAO_PIX,
            jobId: idJobExpiracao(pagamentoId),
            delay: atrasoAte(expiraEm, this.relogio.agora()),
          },
        ),
        TEMPO_LIMITE_CURTO_MS,
      );
    } catch (erro) {
      registro.error(
        `Falha ao agendar a expiração do PIX do pedido ${numeroPedido} da loja ${tenantId}: ${(erro as Error).message}`,
      );
    }
  }
}
