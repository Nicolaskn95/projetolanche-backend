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
const CORPO = Buffer.from('{"data":{"id":"555"}}');
const NOTIFICACAO = {
  cabecalhos: CABECALHOS,
  consulta: CONSULTA,
  corpoBruto: CORPO,
};

const DO_MERCADO_PAGO = {
  provedor: 'mercado_pago',
  requisicao: NOTIFICACAO,
} as const;
const DO_PAGBANK = { provedor: 'pagbank', requisicao: NOTIFICACAO } as const;

describe('WebhookPixControlador (RNF08)', () => {
  let registro: RegistroFalso;
  let recebidas: unknown[];

  const controlador = (resultado: ResultadoRecebimento) =>
    new WebhookPixControlador({
      executar: (provedor: unknown, requisicao: unknown) => {
        recebidas.push([provedor, requisicao]);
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

  it('notificação recebida: { recebido: true }, repassando provedor, cabeçalhos, consulta e corpo bruto', async () => {
    expect(
      await controlador('recebida').receberMercadoPago(DO_MERCADO_PAGO),
    ).toEqual({ recebido: true });
    expect(recebidas).toEqual([['mercado_pago', NOTIFICACAO]]);
    expect(registro.avisos).toEqual([]);
  });

  it('assinatura inválida: ASSINATURA_WEBHOOK_INVALIDA e log de aviso sem o corpo', async () => {
    const erro: unknown = await controlador('invalida')
      .receberMercadoPago(DO_MERCADO_PAGO)
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect((erro as ErroAplicacao).codigo).toBe('ASSINATURA_WEBHOOK_INVALIDA');
    expect(registro.avisos).toEqual([
      expect.stringContaining('assinatura inválida'),
    ]);
  });

  it('rota do PagBank: repassa o provedor pagbank e o corpo bruto, e o corpo não vai para o log', async () => {
    expect(await controlador('recebida').receberPagBank(DO_PAGBANK)).toEqual({
      recebido: true,
    });
    expect(recebidas).toEqual([['pagbank', NOTIFICACAO]]);
    expect(JSON.stringify(registro.avisos)).not.toContain('"data"');
  });
});
