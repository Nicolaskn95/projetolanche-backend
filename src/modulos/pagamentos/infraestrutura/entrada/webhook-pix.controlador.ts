import { Controller, Logger } from '@nestjs/common';

import {
  rotaReceberWebhookPixMercadoPago,
  rotaReceberWebhookPixPagBank,
  type ConfirmacaoWebhook,
} from '../../../../contratos';
import { avisarRecusaDeWebhook } from '../../../../compartilhado/observabilidade/alertas-ativos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { ReceberNotificacaoPix } from '../../aplicacao/casos-de-uso/receber-notificacao-pix.caso-de-uso';
import { assinaturaWebhookInvalida } from '../../dominio/erros-pagamentos';
import {
  NotificacaoPix,
  type NotificacaoDoProvedor,
} from './notificacao-pix.decorator';

const registro = new Logger('WebhookPix');

/**
 * Webhooks dos provedores PIX (RNF05, RNF08). Sem sessão e sem limite de requisições: quem protege
 * é a assinatura, conferida antes de tudo. O corpo bruto só vai para o adaptador conferir a
 * assinatura e nunca entra no log (RNF13).
 */
@Controller()
export class WebhookPixControlador {
  constructor(private readonly receber: ReceberNotificacaoPix) {}

  @Rota(rotaReceberWebhookPixMercadoPago)
  receberMercadoPago(@NotificacaoPix('mercado_pago') n: NotificacaoDoProvedor) {
    return this.receberDe(n);
  }

  @Rota(rotaReceberWebhookPixPagBank)
  receberPagBank(@NotificacaoPix('pagbank') n: NotificacaoDoProvedor) {
    return this.receberDe(n);
  }

  private async receberDe({
    provedor,
    requisicao,
  }: NotificacaoDoProvedor): Promise<ConfirmacaoWebhook> {
    const resultado = await this.receber.executar(provedor, requisicao);
    if (resultado === 'invalida') {
      registro.warn('Notificação do webhook PIX com assinatura inválida.');
      avisarRecusaDeWebhook();
      throw assinaturaWebhookInvalida();
    }
    return { recebido: true };
  }
}
