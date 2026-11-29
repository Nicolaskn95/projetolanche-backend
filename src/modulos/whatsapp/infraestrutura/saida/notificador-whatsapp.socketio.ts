import { Logger } from '@nestjs/common';

import { eventoWhatsappAtualizado } from '../../../../contratos';
import type { EmissorTempoReal } from '../../../../compartilhado/tempo-real/emissor-tempo-real.porta';
import { salaDaLoja } from '../../../../compartilhado/tempo-real/salas';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { WhatsappLoja } from '../../../lojas/dominio/whatsapp-loja';
import { conexaoWhatsappDe } from '../../aplicacao/conexao-whatsapp';
import type { NotificadorWhatsapp } from '../../aplicacao/portas/notificador-whatsapp.porta';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';

const registro = new Logger('NotificadorWhatsapp');

/**
 * Avisos da conexão do WhatsApp pelo Socket.io (RF30, RNF08, RNF13; seção 11.23): emite
 * `whatsapp:atualizado` na sala da loja do canal `/painel`. Não lança e nunca inclui QR Code ou
 * número no log.
 */
export class NotificadorWhatsappSocketio implements NotificadorWhatsapp {
  constructor(private readonly emissor: EmissorTempoReal) {}

  conexaoAtualizada(
    tenantId: TenantId,
    conexao: WhatsappLoja,
    codigoQr: string | null,
  ): void {
    try {
      this.emissor.emitir(
        eventoWhatsappAtualizado.canal,
        salaDaLoja(tenantId),
        eventoWhatsappAtualizado.nome,
        { conexao: conexaoWhatsappDe(conexao), codigoQr },
      );
    } catch (erro) {
      registrarErro(
        registro,
        `Falha ao avisar ${eventoWhatsappAtualizado.nome} em ${eventoWhatsappAtualizado.canal}.`,
        erro,
        { tenantId },
      );
    }
  }
}
