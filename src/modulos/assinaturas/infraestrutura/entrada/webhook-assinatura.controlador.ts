import { Controller, Headers, Logger, Query } from '@nestjs/common';

import {
  rotaReceberWebhookAssinaturaMercadoPago,
  type ConfirmacaoWebhook,
} from '../../../../contratos';
import { avisarRecusaDeWebhook } from '../../../../compartilhado/observabilidade/alertas-ativos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { ReceberNotificacaoAssinatura } from '../../aplicacao/casos-de-uso/receber-notificacao-assinatura.caso-de-uso';
import { notificacaoAssinaturaInvalida } from '../../dominio/erros-assinatura';

const registro = new Logger('WebhookAssinatura');

/**
 * Webhook da assinatura do SaaS no Mercado Pago (seção 11.36; RNF05 (b), RNF08). Sem sessão nem
 * limite de requisições: quem protege é a assinatura digital, conferida antes de tudo. O corpo não
 * é lido nem entra no log (RNF13).
 */
@Controller()
export class WebhookAssinaturaControlador {
  constructor(private readonly receber: ReceberNotificacaoAssinatura) {}

  @Rota(rotaReceberWebhookAssinaturaMercadoPago)
  async receberMercadoPago(
    @Headers() cabecalhos: Record<string, string | string[] | undefined>,
    @Query() consulta: Record<string, unknown>,
  ): Promise<ConfirmacaoWebhook> {
    if (!(await this.receber.executar({ cabecalhos, consulta }))) {
      registro.warn(
        'Notificação da assinatura com assinatura digital inválida.',
      );
      avisarRecusaDeWebhook();
      throw notificacaoAssinaturaInvalida();
    }
    return { recebido: true };
  }
}
