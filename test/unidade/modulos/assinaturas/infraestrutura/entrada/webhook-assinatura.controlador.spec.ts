import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import type { ProcessarNotificacaoAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/processar-notificacao-assinatura.caso-de-uso';
import type { ReceberNotificacaoAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/receber-notificacao-assinatura.caso-de-uso';
import type { NotificacaoAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/portas/cobranca-assinatura.porta';
import { ConsumidorWebhooksAssinatura } from '../../../../../../src/modulos/assinaturas/infraestrutura/entrada/consumidor-webhooks-assinatura';
import { WebhookAssinaturaControlador } from '../../../../../../src/modulos/assinaturas/infraestrutura/entrada/webhook-assinatura.controlador';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const CABECALHOS = { 'x-signature': 'ts=1,v1=abc' };
const CONSULTA = { 'data.id': '7001', type: 'subscription_preapproval' };

describe('WebhookAssinaturaControlador (RNF08)', () => {
  let registro: RegistroFalso;
  let recebidas: unknown[];

  const controlador = (valida: boolean) =>
    new WebhookAssinaturaControlador({
      executar: (requisicao: unknown) => {
        recebidas.push(requisicao);
        return Promise.resolve(valida);
      },
    } as unknown as ReceberNotificacaoAssinatura);

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    recebidas = [];
  });
  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('válida: { recebido: true }, repassando cabeçalhos e consulta', async () => {
    expect(
      await controlador(true).receberMercadoPago(CABECALHOS, CONSULTA),
    ).toEqual({ recebido: true });
    expect(recebidas).toEqual([{ cabecalhos: CABECALHOS, consulta: CONSULTA }]);
    expect(registro.avisos).toEqual([]);
  });

  it('inválida: ASSINATURA_WEBHOOK_INVALIDA e log de aviso sem o corpo', async () => {
    const erro: unknown = await controlador(false)
      .receberMercadoPago(CABECALHOS, CONSULTA)
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect((erro as ErroAplicacao).codigo).toBe('ASSINATURA_WEBHOOK_INVALIDA');
    expect(registro.avisos).toEqual([
      expect.stringContaining('assinatura digital inválida'),
    ]);
  });
});

describe('ConsumidorWebhooksAssinatura (fila webhooks-assinatura)', () => {
  it('processa o job com os dados dele e propaga a falha, para o BullMQ repetir', async () => {
    const processados: NotificacaoAssinatura[] = [];
    let falhar = false;
    const consumidor = new ConsumidorWebhooksAssinatura({
      executar: (dados: NotificacaoAssinatura) => {
        processados.push(dados);
        return falhar ? Promise.reject(new Error('fora')) : Promise.resolve();
      },
    } as unknown as ProcessarNotificacaoAssinatura);
    const job = {
      data: { tipo: 'cobranca', idExterno: '7001' },
    } as Job<NotificacaoAssinatura>;

    await consumidor.process(job);
    falhar = true;
    await expect(consumidor.process(job)).rejects.toThrow('fora');

    expect(processados).toEqual([job.data, job.data]);
  });

  it('desligar antes de iniciar não trava', async () => {
    const consumidor = new ConsumidorWebhooksAssinatura(
      {} as ProcessarNotificacaoAssinatura,
    );

    await expect(
      consumidor.beforeApplicationShutdown(),
    ).resolves.toBeUndefined();
  });
});
