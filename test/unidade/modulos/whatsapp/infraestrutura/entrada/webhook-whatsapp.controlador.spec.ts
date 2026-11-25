import { Logger } from '@nestjs/common';

import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import type {
  ReceberWebhookWhatsapp,
  ResultadoWebhookWhatsapp,
} from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/receber-webhook-whatsapp.caso-de-uso';
import { WebhookWhatsappControlador } from '../../../../../../src/modulos/whatsapp/infraestrutura/entrada/webhook-whatsapp.controlador';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const TOKEN = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CORPO = { event: 'CONNECTION_UPDATE', instance: 'loja-1' };

describe('WebhookWhatsappControlador (RNF08, RNF13)', () => {
  let registro: RegistroFalso;
  let recebidas: [string, unknown][];

  const controlador = (resultado: ResultadoWebhookWhatsapp) =>
    new WebhookWhatsappControlador({
      executar: (token: string, corpo: unknown) => {
        recebidas.push([token, corpo]);
        return Promise.resolve(resultado);
      },
    } as unknown as ReceberWebhookWhatsapp);

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    recebidas = [];
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('notificação recebida: { recebido: true }, sem logs', async () => {
    expect(
      await controlador('recebida').receberEvolution(
        { tokenWebhook: TOKEN },
        CORPO,
      ),
    ).toEqual({ recebido: true });
    expect(recebidas).toEqual([[TOKEN, CORPO]]);
    expect(registro.avisos).toEqual([]);
  });

  it('token inválido: TOKEN_WEBHOOK_INVALIDO e log de aviso sem o token nem o corpo', async () => {
    const erro: unknown = await controlador('token_invalido')
      .receberEvolution({ tokenWebhook: TOKEN }, CORPO)
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect((erro as ErroAplicacao).codigo).toBe('TOKEN_WEBHOOK_INVALIDO');
    expect((erro as ErroAplicacao).message).not.toContain(TOKEN);
    expect(registro.avisos).toEqual([
      expect.stringContaining('/api/webhooks/whatsapp/evolution/:tokenWebhook'),
    ]);
    expect(registro.avisos.join('\n')).not.toContain(TOKEN);
    expect(registro.avisos.join('\n')).not.toContain('CONNECTION_UPDATE');
  });
});
