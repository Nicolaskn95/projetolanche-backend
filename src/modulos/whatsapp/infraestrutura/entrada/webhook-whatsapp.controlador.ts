import { Body, Controller, Logger } from '@nestjs/common';

import {
  rotaReceberWebhookWhatsappEvolution,
  type ConfirmacaoWebhook,
  type ParametrosWebhookWhatsapp,
} from '../../../../contratos';
import { avisarRecusaDeWebhook } from '../../../../compartilhado/observabilidade/alertas-ativos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ReceberWebhookWhatsapp } from '../../aplicacao/casos-de-uso/receber-webhook-whatsapp.caso-de-uso';
import { tokenWebhookInvalido } from '../../dominio/erros-whatsapp';

const registro = new Logger('WebhookWhatsapp');

/**
 * Webhook da Evolution API (RF30, RNF02, RNF08; seção 11.23). Sem sessão e sem limite de
 * requisições: a autenticação é feita pelo hash do token antes de ler o corpo. Token, QR Code e
 * corpo nunca vão para log (RNF13).
 */
@Controller()
export class WebhookWhatsappControlador {
  constructor(private readonly receber: ReceberWebhookWhatsapp) {}

  @Rota(rotaReceberWebhookWhatsappEvolution)
  async receberEvolution(
    @Entrada(rotaReceberWebhookWhatsappEvolution, 'parametros')
    { tokenWebhook }: ParametrosWebhookWhatsapp,
    @Body() corpo: unknown,
  ): Promise<ConfirmacaoWebhook> {
    const resultado = await this.receber.executar(tokenWebhook, corpo);
    if (resultado === 'token_invalido') {
      registro.warn(
        `Notificação em ${rotaReceberWebhookWhatsappEvolution.caminho} com token inválido.`,
      );
      avisarRecusaDeWebhook();
      throw tokenWebhookInvalido();
    }
    return { recebido: true };
  }
}
