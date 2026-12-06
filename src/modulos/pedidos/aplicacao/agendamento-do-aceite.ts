import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { Pedido } from '../dominio/pedido';
import type { AgendadorCancelamento } from './portas/agendador-cancelamento.porta';

/**
 * Depois da unidade de trabalho que pôs o pedido em `novo` (criação com Dinheiro ou Cartão,
 * confirmação do PIX), agenda o cancelamento automático para o limite de aceite gravado (RF37,
 * seção 5.7). Pedido sem prazo gravado não é cancelado sozinho (seção 12.13).
 */
export async function agendarCancelamentoAutomatico(
  agendador: AgendadorCancelamento,
  tenantId: TenantId,
  pedido: Pick<Pedido, 'id' | 'numero' | 'limiteAceiteEm'>,
): Promise<void> {
  if (pedido.limiteAceiteEm === null) return;
  await agendador.agendarCancelamento(
    tenantId,
    pedido.id,
    pedido.limiteAceiteEm,
    pedido.numero,
  );
}
