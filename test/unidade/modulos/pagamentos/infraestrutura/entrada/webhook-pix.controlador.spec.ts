import { Logger } from '@nestjs/common';

import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import type {
  ReceberNotificacaoPix,
  ResultadoRecebimento,
} from '../../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/receber-notificacao-pix.caso-de-uso';
import { WebhookPixControlador } from '../../../../../../src/modulos/pagamentos/infraestrutura/entrada/webhook-pix.controlador';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const CABECALHOS = { 'x-signature': 'ts=1,v1=abc' };
const CONSULTA = { 'data.id': '555', type: 'payment' };

describe('WebhookPixControlador (RNF08)', () => {
  let registro: RegistroFalso;
  let recebidas: unknown[];

  const controlador = (resultado: ResultadoRecebimento) =>
    new WebhookPixControlador({
      executar: (requisicao: unknown) => {
        recebidas.push(requisicao);
        return Promise.resolve(resultado);
      },
    } as unknown as ReceberNotificacaoPix);

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    recebidas = [];
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('notificação recebida: { recebido: true }, repassando cabeçalhos e consulta', async () => {
    expect(
      await controlador('recebida').receberMercadoPago(CABECALHOS, CONSULTA),
    ).toEqual({ recebido: true });
    expect(recebidas).toEqual([{ cabecalhos: CABECALHOS, consulta: CONSULTA }]);
    expect(registro.avisos).toEqual([]);
  });

  it('assinatura inválida: ASSINATURA_WEBHOOK_INVALIDA e log de aviso sem o corpo', async () => {
    const erro: unknown = await controlador('invalida')
      .receberMercadoPago(CABECALHOS, CONSULTA)
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect((erro as ErroAplicacao).codigo).toBe('ASSINATURA_WEBHOOK_INVALIDA');
    expect(registro.avisos).toEqual([
      expect.stringContaining('assinatura inválida'),
    ]);
  });
});
