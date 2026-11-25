import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { WhatsappLoja } from '../../src/modulos/lojas/dominio/whatsapp-loja';
import type { NotificadorWhatsapp } from '../../src/modulos/whatsapp/aplicacao/portas/notificador-whatsapp.porta';

export interface AvisoWhatsapp {
  readonly tenantId: TenantId;
  readonly conexao: WhatsappLoja;
  readonly codigoQr: string | null;
}

/** Implementação em memória de `NotificadorWhatsapp` para testes de unidade. */
export class NotificadorWhatsappMemoria implements NotificadorWhatsapp {
  readonly avisos: AvisoWhatsapp[] = [];

  conexaoAtualizada(
    tenantId: TenantId,
    conexao: WhatsappLoja,
    codigoQr: string | null,
  ): void {
    this.avisos.push({ tenantId, conexao, codigoQr });
  }
}
