import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import type { NotificadorWhatsapp } from '../portas/notificador-whatsapp.porta';

/**
 * Job `qr-code` (RF30; seção 11.23): emite o QR Code novo apenas enquanto a loja estiver em
 * `conectando`. Nunca grava o QR Code no banco.
 */
export class NotificarQrCodeWhatsapp {
  constructor(
    private readonly conexaoLoja: Pick<ConexaoWhatsappLoja, 'obter'>,
    private readonly notificador: NotificadorWhatsapp,
  ) {}

  async executar(tenantId: TenantId, codigoQr: string): Promise<void> {
    const atual = await this.conexaoLoja.obter(tenantId);
    if (atual === null || atual.situacao !== 'conectando') return;
    this.notificador.conexaoAtualizada(tenantId, atual, codigoQr);
  }
}
