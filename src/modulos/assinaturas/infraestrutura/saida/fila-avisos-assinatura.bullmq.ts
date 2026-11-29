import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  FILA_ENVIO_EMAIL,
  type DadosJobAvisoAssinatura,
  idJobAvisoAssinatura,
  JOBS_ENVIO_EMAIL,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AvisoDeVencimento } from '../../dominio/situacao-da-loja';
import type { FilaAvisosAssinatura } from '../../aplicacao/portas/fila-avisos-assinatura.porta';

/**
 * Produtor do job `aviso-assinatura` na fila `envio-email`, com o `jobId` de um por loja e
 * vencimento. Redis fora ou lento lança depois do tempo limite curto (a reavaliação desfaz o aviso).
 */
@Injectable()
export class FilaAvisosAssinaturaBullmq implements FilaAvisosAssinatura {
  constructor(@InjectQueue(FILA_ENVIO_EMAIL) private readonly fila: Queue) {}

  async enfileirar(
    tenantId: TenantId,
    { tipo, vencimentoEm, bloqueioEm }: AvisoDeVencimento,
  ): Promise<void> {
    const dados: DadosJobAvisoAssinatura = {
      tenantId,
      tipo,
      vencimentoEm: vencimentoEm.toISOString(),
      bloqueioEm: bloqueioEm.toISOString(),
    };
    await comTempoLimite(
      this.fila.add(JOBS_ENVIO_EMAIL.avisoAssinatura, dados, {
        jobId: idJobAvisoAssinatura(tenantId, vencimentoEm),
      }),
      TEMPO_LIMITE_CURTO_MS,
    );
  }
}
