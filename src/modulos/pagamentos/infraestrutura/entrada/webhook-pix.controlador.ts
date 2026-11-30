import { Controller, Headers, Logger, Query } from '@nestjs/common';

import {
  rotaReceberWebhookPixMercadoPago,
  type ConfirmacaoWebhook,
} from '../../../../contratos';
import { avisarRecusaDeWebhook } from '../../../../compartilhado/observabilidade/alertas-ativos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { ReceberNotificacaoPix } from '../../aplicacao/casos-de-uso/receber-notificacao-pix.caso-de-uso';
import { assinaturaWebhookInvalida } from '../../dominio/erros-pagamentos';

const registro = new Logger('WebhookPix');

/**
 * Webhook do Mercado Pago (RNF05, RNF08). Sem sessão e sem limite de requisições: quem protege é a
 * assinatura, conferida antes de tudo. O corpo não é lido nem entra no log (RNF13).
 */
@Controller()
export class WebhookPixControlador {
  constructor(private readonly receber: ReceberNotificacaoPix) {}

  @Rota(rotaReceberWebhookPixMercadoPago)
  async receberMercadoPago(
    @Headers() cabecalhos: Record<string, string | string[] | undefined>,
    @Query() consulta: Record<string, unknown>,
  ): Promise<ConfirmacaoWebhook> {
    const resultado = await this.receber.executar({ cabecalhos, consulta });
    if (resultado === 'invalida') {
      registro.warn('Notificação do webhook PIX com assinatura inválida.');
      avisarRecusaDeWebhook();
      throw assinaturaWebhookInvalida();
    }
    return { recebido: true };
  }
}
