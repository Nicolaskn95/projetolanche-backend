import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Agenda os jobs do PIX nas filas (ARQUITETURA-BACKEND.md, seção 2.7; seção 11.20). Chamado só
 * depois da unidade de trabalho confirmada. Não lança: uma falha vira log de erro com a loja e o
 * número do pedido (RNF13), e a varredura da seção 11.18 cobre.
 */
export interface AgendadorPix {
  /** Expira o pagamento ainda pendente em `expiraEm` (seção 5.4); um job por pagamento. */
  agendarExpiracao(
    tenantId: TenantId,
    pagamentoId: string,
    expiraEm: Date,
    numeroPedido: number,
  ): Promise<void>;
}

export const AGENDADOR_PIX = Symbol('AGENDADOR_PIX');
