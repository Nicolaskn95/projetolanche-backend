import { createHmac } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { CobrancaAssinaturaIndisponivel } from '../../../../../../src/modulos/assinaturas/aplicacao/portas/cobranca-assinatura.porta';
import { CobrancaAssinaturaMercadoPago } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/cobranca-assinatura.mercado-pago';
import {
  centavosParaValorAssinatura,
  converterStatusCobranca,
  converterStatusPreapproval,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/conversoes-assinatura-mercado-pago';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;

const SEGREDO = 'segredo-webhook-assinatura';
const NOVA = {
  referencia: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  descricao: 'Mensalidade Pro',
  valorMensal: 4990,
  emailPagador: 'ana@example.com',
  inicioCobranca: new Date('2026-12-06T12:00:00.000Z'),
  urlRetorno: 'http://painel.teste/painel/assinatura',
};

describe('conversões da assinatura do Mercado Pago (seção 11.36)', () => {
  it.each([
    ['pending', 'aguardando_autorizacao'],
    ['authorized', 'autorizada'],
    ['paused', 'pausada'],
    ['cancelled', 'cancelada'],
  ] as const)('preapproval %s vira %s', (status, situacao) => {
    expect(converterStatusPreapproval(status)).toBe(situacao);
  });

  it.each([
    ['approved', 'aprovada'],
    ['rejected', 'recusada'],
    [undefined, 'pendente'],
    ['pending', 'pendente'],
    ['in_process', 'pendente'],
    ['refunded', 'outra'],
    ['cancelled', 'outra'],
  ])('pagamento %s vira %s', (status, situacao) => {
    expect(converterStatusCobranca(status)).toBe(situacao);
  });

  it('centavos para o número em reais', () => {
    expect(centavosParaValorAssinatura(4990)).toBe(49.9);
    expect(centavosParaValorAssinatura(1)).toBe(0.01);
  });
});

describe('CobrancaAssinaturaMercadoPago contra o servidor HTTP simulado (seção 11.36)', () => {
  let simulado: Simulado;
  let mp: CobrancaAssinaturaMercadoPago;

  const montar = (tempoLimiteMs?: number) =>
    new CobrancaAssinaturaMercadoPago(
      {
        urlApi: simulado.url,
        tokenAcesso: 'token-saas',
        segredoWebhook: SEGREDO,
      },
      tempoLimiteMs,
    );
  const indisponivel = expect.any(CobrancaAssinaturaIndisponivel) as unknown;

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
  });
  afterAll(() => simulado.fechar());
  beforeEach(() => {
    simulado.limpar();
    mp = montar();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('criarAssinatura', () => {
    it('cria a assinatura pendente mensal com o token do SaaS e devolve id e página', async () => {
      simulado.responder('POST', '/preapproval', {
        status: 201,
        corpo: { id: 'pre-1', init_point: 'https://mp.teste/checkout?pre=1' },
      });

      const criada = await mp.criarAssinatura(NOVA);

      expect(criada).toEqual({
        idExterno: 'pre-1',
        urlPagamento: 'https://mp.teste/checkout?pre=1',
      });
      const [requisicao] = simulado.recebidas;
      expect(requisicao.cabecalhos.authorization).toBe('Bearer token-saas');
      expect(requisicao.cabecalhos['content-type']).toBe('application/json');
      expect(requisicao.corpo).toEqual({
        reason: 'Mensalidade Pro',
        external_reference: NOVA.referencia,
        payer_email: 'ana@example.com',
        back_url: NOVA.urlRetorno,
        status: 'pending',
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: 49.9,
          currency_id: 'BRL',
          start_date: '2026-12-06T12:00:00.000Z',
        },
      });
    });

    it('E6-4 (a): sem início, a cobrança é na hora (não envia start_date)', async () => {
      simulado.responder('POST', '/preapproval', {
        status: 201,
        corpo: { id: 'pre-1', init_point: 'https://mp.teste/x' },
      });

      await mp.criarAssinatura({ ...NOVA, inicioCobranca: null });

      const corpo = simulado.recebidas[0].corpo as {
        auto_recurring: Record<string, unknown>;
      };
      expect(corpo.auto_recurring).not.toHaveProperty('start_date');
    });

    it.each([
      ['5xx', { status: 500, corpo: { message: 'erro' } }],
      ['4xx', { status: 400, corpo: { message: 'payer_email inválido' } }],
      ['corpo fora do formato', { status: 201, corpo: { id: 'pre-1' } }],
      ['corpo que não é JSON', { status: 201, texto: 'oi' }],
    ])('%s: Indisponivel', async (_caso, resposta) => {
      simulado.responder('POST', '/preapproval', resposta);

      await expect(mp.criarAssinatura(NOVA)).rejects.toEqual(indisponivel);
    });

    it('4xx vai para o log com o status e o caminho, sem o e-mail', async () => {
      const aviso = jest.spyOn(Logger.prototype, 'warn');
      simulado.responder('POST', '/preapproval', {
        status: 400,
        corpo: { message: 'inválido' },
      });

      await expect(mp.criarAssinatura(NOVA)).rejects.toThrow();

      expect(aviso).toHaveBeenCalledWith(
        'Mercado Pago respondeu 400 em POST /preapproval: inválido',
      );
    });

    it('tempo esgotado: Indisponivel', async () => {
      mp = montar(20);
      simulado.responder('POST', '/preapproval', {
        status: 201,
        corpo: { id: 'pre-1', init_point: 'https://mp.teste/x' },
        esperaMs: 200,
      });

      await expect(mp.criarAssinatura(NOVA)).rejects.toEqual(indisponivel);
    });

    it('servidor fora do ar: Indisponivel', async () => {
      mp = new CobrancaAssinaturaMercadoPago({
        urlApi: 'http://127.0.0.1:1',
        tokenAcesso: 't',
        segredoWebhook: SEGREDO,
      });

      await expect(mp.criarAssinatura(NOVA)).rejects.toEqual(indisponivel);
    });
  });

  describe('consultarAssinatura', () => {
    it('lê situação, próxima cobrança e referência', async () => {
      simulado.responder('GET', '/preapproval/pre%2F1', {
        status: 200,
        corpo: {
          id: 'pre/1',
          status: 'authorized',
          next_payment_date: '2027-01-06T09:00:00.000-03:00',
          external_reference: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        },
      });

      expect(await mp.consultarAssinatura('pre/1')).toEqual({
        situacao: 'autorizada',
        proximaCobrancaEm: new Date('2027-01-06T12:00:00.000Z'),
        referencia: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      });
    });

    it('sem próxima cobrança nem referência: null', async () => {
      simulado.responder('GET', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'pending', next_payment_date: null },
      });

      expect(await mp.consultarAssinatura('pre-1')).toEqual({
        situacao: 'aguardando_autorizacao',
        proximaCobrancaEm: null,
        referencia: null,
      });
    });

    it('referência numérica vira texto', async () => {
      simulado.responder('GET', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'paused', external_reference: 123 },
      });

      expect((await mp.consultarAssinatura('pre-1')).referencia).toBe('123');
    });

    it('status desconhecido: Indisponivel (fora do formato)', async () => {
      simulado.responder('GET', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'finished' },
      });

      await expect(mp.consultarAssinatura('pre-1')).rejects.toEqual(
        indisponivel,
      );
    });
  });

  describe('consultarCobranca', () => {
    const CORPO = {
      id: 7001,
      preapproval_id: 'pre-1',
      transaction_amount: 49.9,
      debit_date: '2026-12-06T09:00:00.000-03:00',
      date_created: '2026-12-05T09:00:00.000-03:00',
      payment: { id: 99, status: 'approved', status_detail: 'accredited' },
    };

    it('aprovada: assinatura, valor em centavos e data do débito', async () => {
      simulado.responder('GET', '/authorized_payments/7001', {
        status: 200,
        corpo: CORPO,
      });

      expect(await mp.consultarCobranca('7001')).toEqual({
        idAssinatura: 'pre-1',
        situacao: 'aprovada',
        valor: 4990,
        cobradaEm: new Date('2026-12-06T12:00:00.000Z'),
      });
      expect(simulado.recebidas[0].cabecalhos.authorization).toBe(
        'Bearer token-saas',
      );
    });

    it('sem pagamento: pendente; valor em texto', async () => {
      simulado.responder('GET', '/authorized_payments/7001', {
        status: 200,
        corpo: { ...CORPO, transaction_amount: '49.90', payment: null },
      });

      expect(await mp.consultarCobranca('7001')).toEqual({
        idAssinatura: 'pre-1',
        situacao: 'pendente',
        valor: 4990,
        cobradaEm: new Date('2026-12-06T12:00:00.000Z'),
      });
    });

    it('sem data do débito: Indisponivel (fora do formato)', async () => {
      simulado.responder('GET', '/authorized_payments/7001', {
        status: 200,
        corpo: { ...CORPO, debit_date: null },
      });

      await expect(mp.consultarCobranca('7001')).rejects.toEqual(indisponivel);
    });

    it('3xx com corpo no formato: Indisponivel', async () => {
      simulado.responder('GET', '/authorized_payments/7001', {
        status: 300,
        corpo: CORPO,
      });

      await expect(mp.consultarCobranca('7001')).rejects.toEqual(indisponivel);
    });

    it('5xx: Indisponivel', async () => {
      simulado.responder('GET', '/authorized_payments/7001', { status: 503 });

      await expect(mp.consultarCobranca('7001')).rejects.toEqual(indisponivel);
    });
  });

  describe('cancelarAssinatura', () => {
    it('cancela pela troca de status', async () => {
      simulado.responder('PUT', '/preapproval/pre-1', {
        status: 200,
        corpo: { id: 'pre-1', status: 'cancelled' },
      });

      await mp.cancelarAssinatura('pre-1');

      expect(simulado.recebidas).toHaveLength(1);
      expect(simulado.recebidas[0].corpo).toEqual({ status: 'cancelled' });
    });

    it('recusado porque já estava cancelada: sucesso', async () => {
      simulado.responder('PUT', '/preapproval/pre-1', {
        status: 400,
        corpo: { message: 'já cancelada' },
      });
      simulado.responder('GET', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'cancelled' },
      });

      await expect(mp.cancelarAssinatura('pre-1')).resolves.toBeUndefined();
    });

    it('3xx no cancelamento: relê antes de dar por cancelada', async () => {
      simulado.responder('PUT', '/preapproval/pre-1', { status: 300 });
      simulado.responder('GET', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'authorized' },
      });

      await expect(mp.cancelarAssinatura('pre-1')).rejects.toEqual(
        indisponivel,
      );
    });

    it('recusado e não cancelada: Indisponivel', async () => {
      simulado.responder('PUT', '/preapproval/pre-1', { status: 400 });
      simulado.responder('GET', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'pending' },
      });

      await expect(mp.cancelarAssinatura('pre-1')).rejects.toEqual(
        indisponivel,
      );
    });

    it('5xx: Indisponivel sem reler', async () => {
      simulado.responder('PUT', '/preapproval/pre-1', { status: 500 });

      await expect(mp.cancelarAssinatura('pre-1')).rejects.toEqual(
        indisponivel,
      );
      expect(simulado.recebidas).toHaveLength(1);
    });
  });

  describe('validarNotificacao (RNF08)', () => {
    const assinar = (id: string, requisicao: string, ts: string) =>
      `ts=${ts},v1=${createHmac('sha256', SEGREDO)
        .update(`id:${id};request-id:${requisicao};ts:${ts};`)
        .digest('hex')}`;
    const notificacao = (
      type: string | undefined,
      assinatura = assinar('7001', 'req-1', '1700000000'),
    ) => ({
      cabecalhos: { 'x-signature': assinatura, 'x-request-id': 'req-1' },
      consulta: { 'data.id': '7001', ...(type && { type }) },
    });

    it.each([
      ['subscription_preapproval', 'assinatura'],
      ['subscription_authorized_payment', 'cobranca'],
    ])('certa, tópico %s: %s', (topico, tipo) => {
      expect(mp.validarNotificacao(notificacao(topico))).toEqual({
        tipo,
        idExterno: '7001',
      });
    });

    it.each([['payment'], ['subscription_preapproval_plan'], [undefined]])(
      'certa, tópico %s: ignorar',
      (topico) => {
        expect(mp.validarNotificacao(notificacao(topico))).toEqual({
          tipo: 'ignorar',
        });
      },
    );

    it('assinatura errada: invalida', () => {
      expect(
        mp.validarNotificacao(
          notificacao(
            'subscription_preapproval',
            assinar('7002', 'req-1', '1700000000'),
          ),
        ),
      ).toEqual({ tipo: 'invalida' });
    });

    it('assinatura de outro segredo (o do PIX): invalida', () => {
      const ts = '1700000000';
      const doPix = `ts=${ts},v1=${createHmac('sha256', 'segredo-webhook')
        .update(`id:7001;request-id:req-1;ts:${ts};`)
        .digest('hex')}`;

      expect(
        mp.validarNotificacao(notificacao('subscription_preapproval', doPix)),
      ).toEqual({ tipo: 'invalida' });
    });

    it('sem x-signature ou sem data.id: invalida', () => {
      expect(
        mp.validarNotificacao({
          cabecalhos: { 'x-request-id': 'req-1' },
          consulta: { 'data.id': '7001', type: 'subscription_preapproval' },
        }),
      ).toEqual({ tipo: 'invalida' });
      expect(
        mp.validarNotificacao({
          ...notificacao('subscription_preapproval'),
          consulta: { type: 'subscription_preapproval' },
        }),
      ).toEqual({ tipo: 'invalida' });
    });
  });
});
