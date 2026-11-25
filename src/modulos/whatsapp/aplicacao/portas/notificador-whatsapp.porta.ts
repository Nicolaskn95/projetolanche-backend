import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { WhatsappLoja } from '../../../lojas/dominio/whatsapp-loja';

/**
 * Avisos em tempo real sobre a conexão do WhatsApp da loja (RF30; ARQUITETURA-BACKEND.md, seção
 * 2.8). Nunca lança: falha de emissão vira log e o processamento da fila segue.
 */
export interface NotificadorWhatsapp {
  conexaoAtualizada(
    tenantId: TenantId,
    conexao: WhatsappLoja,
    codigoQr: string | null,
  ): void;
}

export const NOTIFICADOR_WHATSAPP = Symbol('NOTIFICADOR_WHATSAPP');
