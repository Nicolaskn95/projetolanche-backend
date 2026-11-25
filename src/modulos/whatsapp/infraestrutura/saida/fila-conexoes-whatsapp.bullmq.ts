import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { JobsOptions, Queue } from 'bullmq';

import {
  FILA_CONEXOES_WHATSAPP,
  JOBS_CONEXOES_WHATSAPP,
  OPCOES_JOB_QR_CODE_WHATSAPP,
  OPCOES_PADRAO_JOB,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { FilaConexoesWhatsapp } from '../../aplicacao/portas/fila-conexoes-whatsapp.porta';

/**
 * Produtor da fila `conexoes-whatsapp` (seções 11.23 e 11.26). Redis fora ou lento lança após o
 * tempo limite curto sem incluir o QR Code na mensagem de erro (RNF02, RNF08).
 */
@Injectable()
export class FilaConexoesWhatsappBullmq implements FilaConexoesWhatsapp {
  constructor(
    @InjectQueue(FILA_CONEXOES_WHATSAPP) private readonly fila: Queue,
  ) {}

  enfileirarAtualizarConexao(tenantId: TenantId): Promise<void> {
    return this.enfileirar(
      JOBS_CONEXOES_WHATSAPP.atualizarConexao,
      { tenantId },
      OPCOES_PADRAO_JOB,
    );
  }

  enfileirarQrCode(tenantId: TenantId, codigoQr: string): Promise<void> {
    return this.enfileirar(
      JOBS_CONEXOES_WHATSAPP.qrCode,
      { tenantId, codigoQr },
      OPCOES_JOB_QR_CODE_WHATSAPP,
    );
  }

  private async enfileirar(
    nome: string,
    dados: object,
    opcoes: JobsOptions,
  ): Promise<void> {
    try {
      await comTempoLimite(
        this.fila.add(nome, dados, opcoes),
        TEMPO_LIMITE_CURTO_MS,
      );
    } catch (erro) {
      throw new Error(
        `Falha ao enfileirar ${nome}: ${(erro as Error).message}`,
      );
    }
  }
}
