import type { StatusPedido } from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { statusTemMensagem } from '../dominio/mensagem-status';
import type { AgendadorMensagens } from './portas/agendador-mensagens.porta';

/**
 * Depois de uma mudança de status gravada, agenda a mensagem ao cliente se o status tem uma
 * (seção 5.1, seção 11.24). Chamado só quando a mudança aconteceu, nunca na repetição idempotente.
 */
export async function agendarMensagemDaMudanca(
  agendador: AgendadorMensagens,
  tenantId: TenantId,
  pedido: { readonly id: string; readonly numero: number },
  status: StatusPedido,
): Promise<void> {
  if (!statusTemMensagem(status)) return;
  await agendador.agendarMensagemStatus(
    tenantId,
    pedido.id,
    status,
    pedido.numero,
  );
}
