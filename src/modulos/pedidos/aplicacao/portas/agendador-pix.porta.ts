import type { ProvedorPix } from '../../../../contratos';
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
  /**
   * Estorna o pagamento já aprovado no provedor (seção 5.4, seção 11.19); um job por pagamento. O
   * consumidor é da fatia B26.
   */
  agendarEstorno(
    tenantId: TenantId,
    pagamentoId: string,
    numeroPedido: number,
  ): Promise<void>;
  /**
   * Reconsulta o pagamento no provedor pelo job `notificacao-pagamento` (seção 11.18, "Reconsulta";
   * E3-7 b): um pagamento aprovado com outro valor que chegou com o pedido ainda aguardando só
   * gerou log, e o provedor não notifica de novo. Um job por pagamento. `tenantId` e `numeroPedido`
   * só vão para o log de falha (RNF13); os dados do job são `{ provedor, idExterno }`.
   */
  agendarReconsulta(
    tenantId: TenantId,
    provedor: ProvedorPix,
    idExterno: string,
    pagamentoId: string,
    numeroPedido: number,
  ): Promise<void>;
}

export const AGENDADOR_PIX = Symbol('AGENDADOR_PIX');
