import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { JobsOptions, Queue } from 'bullmq';

import {
  atrasoAte,
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
  FILA_WEBHOOKS_PIX,
  idJobEstorno,
  idJobExpiracao,
  idJobReconsulta,
  JOBS_ESTORNOS_PIX,
  JOBS_EXPIRACAO_PIX,
  JOBS_WEBHOOKS_PIX,
  OPCOES_JOB_ESTORNOS_PIX,
  OPCOES_JOB_EXPIRACAO_PIX,
  OPCOES_PADRAO_JOB,
} from '../../../../compartilhado/filas/filas';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import {
  RELOGIO,
  type Relogio,
} from '../../../../compartilhado/tempo/relogio.porta';
import type { ProvedorPix } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AgendadorPix } from '../../aplicacao/portas/agendador-pix.porta';

const registro = new Logger('AgendadorPix');

/**
 * Produtor das filas `expiracao-pix`, `estornos-pix` e `webhooks-pix` (seção 11.20): o job com o
 * `jobId` do pagamento (`expirar-`, `estornar-` ou `reconsultar-<pagamentoId>`), que o BullMQ não repete. Não
 * lança e não segura a resposta: Redis fora ou lento vira log de erro com a loja e o número do
 * pedido (RNF02, RNF13).
 */
@Injectable()
export class AgendadorPixBullmq implements AgendadorPix {
  constructor(
    @InjectQueue(FILA_EXPIRACAO_PIX) private readonly filaExpiracao: Queue,
    @InjectQueue(FILA_ESTORNOS_PIX) private readonly filaEstornos: Queue,
    @InjectQueue(FILA_WEBHOOKS_PIX) private readonly filaWebhooks: Queue,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  agendarExpiracao(
    tenantId: TenantId,
    pagamentoId: string,
    expiraEm: Date,
    numeroPedido: number,
  ): Promise<void> {
    return this.agendar(
      this.filaExpiracao,
      JOBS_EXPIRACAO_PIX.expirarPagamento,
      { tenantId, pagamentoId },
      {
        ...OPCOES_JOB_EXPIRACAO_PIX,
        jobId: idJobExpiracao(pagamentoId),
        delay: atrasoAte(expiraEm, this.relogio.agora()),
      },
      `a expiração do PIX do pedido ${numeroPedido} da loja ${tenantId}`,
    );
  }

  agendarEstorno(
    tenantId: TenantId,
    pagamentoId: string,
    numeroPedido: number,
  ): Promise<void> {
    return this.agendar(
      this.filaEstornos,
      JOBS_ESTORNOS_PIX.estornarPagamento,
      { tenantId, pagamentoId },
      { ...OPCOES_JOB_ESTORNOS_PIX, jobId: idJobEstorno(pagamentoId) },
      `o estorno do PIX do pedido ${numeroPedido} da loja ${tenantId}`,
    );
  }

  agendarReconsulta(
    tenantId: TenantId,
    provedor: ProvedorPix,
    idExterno: string,
    pagamentoId: string,
    numeroPedido: number,
  ): Promise<void> {
    return this.agendar(
      this.filaWebhooks,
      JOBS_WEBHOOKS_PIX.notificacaoPagamento,
      { provedor, idExterno },
      { ...OPCOES_PADRAO_JOB, jobId: idJobReconsulta(pagamentoId) },
      `a reconsulta do PIX do pedido ${numeroPedido} da loja ${tenantId}`,
    );
  }

  private async agendar(
    fila: Queue,
    nome: string,
    dados: object,
    opcoes: JobsOptions,
    descricao: string,
  ): Promise<void> {
    try {
      await comTempoLimite(
        fila.add(nome, dados, opcoes),
        TEMPO_LIMITE_CURTO_MS,
      );
    } catch (erro) {
      registro.error(
        `Falha ao agendar ${descricao}: ${(erro as Error).message}`,
      );
    }
  }
}
