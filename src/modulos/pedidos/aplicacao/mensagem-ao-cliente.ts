import type { StatusPedido } from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { MudancaDeStatus } from '../dominio/mudanca-status';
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

/**
 * Despacho com entregador: depois da gravação, agenda a mensagem ao motoboy com o endereço e o valor
 * a cobrar (RF28, seção 11.25). Sem entregador na mudança, nada é agendado.
 */
export async function agendarMensagemDoEntregador(
  agendador: AgendadorMensagens,
  tenantId: TenantId,
  pedido: { readonly id: string; readonly numero: number },
  mudanca: MudancaDeStatus,
): Promise<void> {
  if (mudanca.campos.entregador === undefined) return;
  await agendador.agendarMensagemEntregador(tenantId, pedido.id, pedido.numero);
}
