import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Produtor da fila `conexoes-whatsapp` (ARQUITETURA.md, seções 11.23 e 11.26).
 * Recebe apenas os dados necessários para o job; falha ao enfileirar lança para o webhook
 * responder `ERRO_INTERNO` e a Evolution API repetir a entrega (RNF02).
 */
export interface FilaConexoesWhatsapp {
  enfileirarAtualizarConexao(tenantId: TenantId): Promise<void>;
  enfileirarQrCode(tenantId: TenantId, codigoQr: string): Promise<void>;
}

export const FILA_CONEXOES_WHATSAPP_PORTA = Symbol(
  'FILA_CONEXOES_WHATSAPP_PORTA',
);
