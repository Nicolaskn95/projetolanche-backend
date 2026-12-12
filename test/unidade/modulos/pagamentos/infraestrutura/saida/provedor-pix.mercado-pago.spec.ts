import { createHmac } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import {
  subirMercadoPagoSimulado,
  type RequisicaoRecebida,
} from '../../../../../apoio/mercado-pago-simulado';
import {
  CodigoRecusado,
  CredenciaisRecusadas,
  EstornoRecusado,
  ProvedorIndisponivel,
  type RequisicaoNotificacao,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ProvedorPixMercadoPago } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/provedor-pix.mercado-pago';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;

const AGORA = new Date('2026-11-21T12:00:00.000Z');
const TOKEN_JSON = {
  access_token: 'APP_USR-novo',
  refresh_token: 'TG-novo',
  expires_in: 15552000,
  user_id: 998877,
};

describe('ProvedorPixMercadoPago contra o servidor HTTP simulado (seção 11.14, RF29)', () => {
  let simulado: Simulado;
  let provedor: ProvedorPixMercadoPago;

  const montar = (tempoLimiteMs?: number) =>
    new ProvedorPixMercadoPago(
      { ...CONFIGURACAO_TESTE.mercadoPago, urlApi: simulado.url },
      new RelogioFixo(AGORA),
      tempoLimiteMs,
    );
  const ultima = (): RequisicaoRecebida => simulado.recebidas.at(-1)!;

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
  });
  afterAll(() => simulado.fechar());
  beforeEach(() => {
    simulado.limpar();
    provedor = montar();
  });

  describe('montarUrlAutorizacao', () => {
    it('monta a página de autorização com a aplicação, o estado e o retorno', () => {
      const url = new URL(
        provedor.montarUrlAutorizacao(
          'estado-1',
          'http://painel.teste/retorno',
        ),
      );

      expect(`${url.origin}${url.pathname}`).toBe(
        CONFIGURACAO_TESTE.mercadoPago.urlAutorizacao,
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: 'id-cliente',
        response_type: 'code',
        platform_id: 'mp',
        state: 'estado-1',
        redirect_uri: 'http://painel.teste/retorno',
      });
    });
  });

  describe('trocarCodigo', () => {
    it('troca o código pelas credenciais, com a validade a partir do relógio', async () => {
      simulado.responder('POST', '/oauth/token', {
        status: 200,
        corpo: TOKEN_JSON,
      });

      const credenciais = await provedor.trocarCodigo(
        'codigo-1',
        'http://painel.teste/retorno',
      );

      expect(credenciais).toEqual({
        idConta: '998877',
        tokenAcesso: 'APP_USR-novo',
        tokenRenovacao: 'TG-novo',
        expiraEm: new Date(AGORA.getTime() + 15552000 * 1000),
      });
      expect(ultima().corpo).toEqual({
        client_id: 'id-cliente',
        client_secret: 'segredo-cliente',
        grant_type: 'authorization_code',
        code: 'codigo-1',
        redirect_uri: 'http://painel.teste/retorno',
      });
    });

    it.each([400, 401, 403, 404])(
      'código recusado (%i): CodigoRecusado',
      async (status) => {
        simulado.responder('POST', '/oauth/token', {
          status,
          corpo: { error: 'invalid_grant' },
        });

        await expect(provedor.trocarCodigo('c', 'u')).rejects.toBeInstanceOf(
          CodigoRecusado,
        );
      },
    );

    it('5xx: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/oauth/token', { status: 503 });

      await expect(provedor.trocarCodigo('c', 'u')).rejects.toBeInstanceOf(
        ProvedorIndisponivel,
      );
    });

    it('resposta de sucesso sem os campos esperados: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/oauth/token', {
        status: 200,
        corpo: { access_token: 'x' },
      });

      await expect(provedor.trocarCodigo('c', 'u')).rejects.toBeInstanceOf(
        ProvedorIndisponivel,
      );
    });
  });

  describe('renovarCredenciais', () => {
    it('renova com o token de renovação e devolve os tokens novos', async () => {
      simulado.responder('POST', '/oauth/token', {
        status: 200,
        corpo: TOKEN_JSON,
      });

      expect(await provedor.renovarCredenciais('TG-antigo')).toEqual({
        tokenAcesso: 'APP_USR-novo',
        tokenRenovacao: 'TG-novo',
        expiraEm: new Date(AGORA.getTime() + 15552000 * 1000),
      });
      expect(ultima().corpo).toEqual({
        client_id: 'id-cliente',
        client_secret: 'segredo-cliente',
        grant_type: 'refresh_token',
        refresh_token: 'TG-antigo',
      });
    });

    it.each([400, 401, 403])(
      'recusada (%i): CredenciaisRecusadas',
      async (status) => {
        simulado.responder('POST', '/oauth/token', { status, corpo: {} });

        await expect(provedor.renovarCredenciais('t')).rejects.toBeInstanceOf(
          CredenciaisRecusadas,
        );
      },
    );
  });

  describe('criarCobranca', () => {
    const cobranca = {
      valor: 1999,
      descricao: 'Pedido na Lanche Ana',
      referencia: 'chave-do-pedido',
      chaveIdempotencia: 'chave-do-pedido-1999',
      expiraEm: new Date('2026-11-21T12:30:00.000Z'),
      cpfPagador: null,
      nomePagador: 'Maria da Silva',
    };
    const sucesso = {
      status: 201,
      corpo: {
        id: 'ORD01ABC',
        status: 'action_required',
        status_detail: 'waiting_transfer',
        transactions: {
          payments: [
            {
              id: 'PAY01ABC',
              payment_method: { qr_code: '000201copiaecola' },
            },
          ],
        },
      },
    };

    it('cria a order PIX e devolve id da order e Copia e Cola', async () => {
      simulado.responder('POST', '/v1/orders', sucesso);

      expect(await provedor.criarCobranca('TOKEN', cobranca)).toEqual({
        idExterno: 'ORD01ABC',
        copiaECola: '000201copiaecola',
      });
    });

    it('envia payer.first_name só quando há nome de pagador configurado (teste local)', async () => {
      simulado.responder('POST', '/v1/orders', sucesso);
      const comNome = new ProvedorPixMercadoPago(
        {
          ...CONFIGURACAO_TESTE.mercadoPago,
          urlApi: simulado.url,
          nomePagador: 'APRO',
        },
        new RelogioFixo(AGORA),
      );

      await comNome.criarCobranca('TOKEN', cobranca);

      expect((ultima().corpo as { payer: unknown }).payer).toEqual({
        email: 'pagador@projetolanche.local',
        first_name: 'APRO',
      });
    });

    it('envia o token da loja, a idempotência, valores em texto, a expiração em duração e só o e-mail fixo do pagador (RF04, RNF09)', async () => {
      simulado.responder('POST', '/v1/orders', sucesso);

      await provedor.criarCobranca('TOKEN', cobranca);

      expect(ultima().cabecalhos['authorization']).toBe('Bearer TOKEN');
      expect(ultima().cabecalhos['x-idempotency-key']).toBe(
        'chave-do-pedido-1999',
      );
      expect(ultima().corpo).toEqual({
        type: 'online',
        processing_mode: 'automatic',
        external_reference: 'chave-do-pedido',
        total_amount: '19.99',
        description: 'Pedido na Lanche Ana',
        payer: { email: 'pagador@projetolanche.local' },
        transactions: {
          payments: [
            {
              amount: '19.99',
              payment_method: { id: 'pix', type: 'bank_transfer' },
              expiration_time: 'PT31M',
            },
          ],
        },
      });
    });

    it('token recusado (401): CredenciaisRecusadas', async () => {
      simulado.responder('POST', '/v1/orders', { status: 401, corpo: {} });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(CredenciaisRecusadas);
    });

    it('403 (ex.: pagador, código 4390): não é credencial recusada, é ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/orders', {
        status: 403,
        corpo: { cause: [{ code: 4390, description: 'payer' }] },
      });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('5xx: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/orders', { status: 500 });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it.each([
      ['sem o Copia e Cola', { id: 'ORD1', transactions: { payments: [] } }],
      ['sem id', { transactions: sucesso.corpo.transactions }],
    ])('resposta %s: ProvedorIndisponivel', async (_caso, corpo) => {
      simulado.responder('POST', '/v1/orders', { status: 201, corpo });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('resposta que não é JSON: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/orders', {
        status: 201,
        texto: '<html>',
      });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('registra status e causa do erro, sem token nem o identificador (RNF13)', async () => {
      const registro = new RegistroFalso();
      Logger.overrideLogger(registro);
      simulado.responder('POST', '/v1/orders', {
        status: 403,
        corpo: {
          message: 'Invalid user',
          cause: [{ code: 4390, description: 'payer' }],
        },
      });

      await provedor.criarCobranca('TOKEN-SEGREDO', cobranca).catch(() => 0);
      Logger.overrideLogger(false);

      expect(registro.avisos).toEqual([
        'Mercado Pago respondeu 403 em POST /v1/orders: Invalid user | 4390 payer ProvedorPixMercadoPago',
      ]);
    });

    it('registra também o 400', async () => {
      const registro = new RegistroFalso();
      Logger.overrideLogger(registro);
      simulado.responder('POST', '/v1/orders', {
        status: 400,
        corpo: { message: 'ruim' },
      });

      await provedor.criarCobranca('t', cobranca).catch(() => 0);
      Logger.overrideLogger(false);

      expect(registro.avisos).toHaveLength(1);
    });

    it('registra o caminho de consulta sem o identificador da order', async () => {
      const registro = new RegistroFalso();
      Logger.overrideLogger(registro);
      simulado.responder('GET', '/v1/orders/ORD55', {
        status: 404,
        corpo: { errors: [{ code: 'order_not_found', message: 'sem order' }] },
      });

      await provedor.consultarPagamento('t', 'ORD55').catch(() => 0);
      Logger.overrideLogger(false);

      expect(registro.avisos).toEqual([
        'Mercado Pago respondeu 404 em GET /v1/orders/{id}: order_not_found sem order ProvedorPixMercadoPago',
      ]);
    });
  });

  describe('consultarPagamento', () => {
    it.each([
      ['action_required', 'waiting_transfer', 'pendente'],
      ['processed', 'accredited', 'aprovado'],
      ['refunded', 'refunded', 'estornado'],
      ['canceled', 'canceled', 'outra'],
    ])(
      'order %s/%s vira %s, com o valor em centavos',
      async (status, detalhe, situacao) => {
        simulado.responder('GET', '/v1/orders/ORD55', {
          status: 200,
          corpo: { status, status_detail: detalhe, total_amount: '19.99' },
        });

        expect(await provedor.consultarPagamento('TOKEN', 'ORD55')).toEqual({
          situacao,
          valor: 1999,
        });
        expect(ultima().cabecalhos['authorization']).toBe('Bearer TOKEN');
      },
    );

    it('token recusado (401): CredenciaisRecusadas; 403 não', async () => {
      simulado.responder('GET', '/v1/orders/ORD55', { status: 401, corpo: {} });
      await expect(
        provedor.consultarPagamento('t', 'ORD55'),
      ).rejects.toBeInstanceOf(CredenciaisRecusadas);

      simulado.responder('GET', '/v1/orders/ORD55', { status: 403, corpo: {} });
      await expect(
        provedor.consultarPagamento('t', 'ORD55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('resposta 300 com corpo válido não é sucesso: ProvedorIndisponivel', async () => {
      simulado.responder('GET', '/v1/orders/ORD55', {
        status: 300,
        corpo: { status: 'processed', total_amount: '1.00' },
      });

      await expect(
        provedor.consultarPagamento('t', 'ORD55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('valor que não é decimal em texto: ProvedorIndisponivel', async () => {
      simulado.responder('GET', '/v1/orders/ORD55', {
        status: 200,
        corpo: { status: 'processed', total_amount: 'dez' },
      });

      await expect(
        provedor.consultarPagamento('t', 'ORD55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('order inexistente (404): ProvedorIndisponivel, resposta fora do esperado', async () => {
      simulado.responder('GET', '/v1/orders/ORD55', { status: 404, corpo: {} });

      await expect(
        provedor.consultarPagamento('t', 'ORD55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });
  });

  describe('estornar', () => {
    const ORDER = {
      status: 200,
      corpo: { transactions: { payments: [{ id: 'PAY55' }] } },
    };
    const CONSULTA = '/v1/orders/ORD55';
    const REEMBOLSO = '/v1/orders/ORD55/refund';
    beforeEach(() => simulado.responder('GET', CONSULTA, ORDER));

    it('estorno integral: transação da order, token da loja e idempotência do estorno', async () => {
      simulado.responder('POST', REEMBOLSO, { status: 201, corpo: {} });

      await provedor.estornar('TOKEN', 'ORD55', 'estorno-abc');

      expect(ultima().corpo).toEqual({ transactions: [{ id: 'PAY55' }] });
      expect(ultima().cabecalhos['authorization']).toBe('Bearer TOKEN');
      expect(ultima().cabecalhos['x-idempotency-key']).toBe('estorno-abc');
    });

    it('order já estornada conta como sucesso', async () => {
      simulado.responder('POST', REEMBOLSO, {
        status: 409,
        corpo: { errors: [{ code: 'order_already_refunded' }] },
      });

      await expect(
        provedor.estornar('t', 'ORD55', 'e'),
      ).resolves.toBeUndefined();
    });

    it('outra recusa do provedor: EstornoRecusado', async () => {
      simulado.responder('POST', REEMBOLSO, {
        status: 409,
        corpo: { errors: [{ code: 'cannot_refund_order' }] },
      });

      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );
    });

    it('recusa sem corpo no formato conhecido: EstornoRecusado', async () => {
      simulado.responder('POST', REEMBOLSO, { status: 400, texto: 'x' });

      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );
    });

    it('401 na consulta ou no estorno: CredenciaisRecusadas; 403 no estorno: EstornoRecusado', async () => {
      simulado.responder('POST', REEMBOLSO, { status: 401, corpo: {} });
      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        CredenciaisRecusadas,
      );

      simulado.responder('POST', REEMBOLSO, { status: 403, corpo: {} });
      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );

      simulado.responder('GET', CONSULTA, { status: 401, corpo: {} });
      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        CredenciaisRecusadas,
      );
    });

    it('order sem transação: ProvedorIndisponivel', async () => {
      simulado.responder('GET', CONSULTA, {
        status: 200,
        corpo: { transactions: { payments: [] } },
      });

      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        ProvedorIndisponivel,
      );
    });

    it('300 e 500 são fora do sucesso: EstornoRecusado e ProvedorIndisponivel', async () => {
      simulado.responder('POST', REEMBOLSO, { status: 300, corpo: {} });
      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );

      simulado.responder('POST', REEMBOLSO, { status: 500 });
      await expect(provedor.estornar('t', 'ORD55', 'e')).rejects.toBeInstanceOf(
        ProvedorIndisponivel,
      );
    });
  });

  describe('tempo esgotado e erro de rede', () => {
    it('resposta mais lenta que o limite: ProvedorIndisponivel', async () => {
      simulado.responder('GET', '/v1/orders/55', {
        status: 200,
        corpo: { status: 'processed', total_amount: '1.00' },
        esperaMs: 300,
      });

      await expect(
        montar(50).consultarPagamento('t', '55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('servidor fora do ar: ProvedorIndisponivel', async () => {
      const fora = await subirMercadoPagoSimulado();
      const urlFora = fora.url;
      await fora.fechar();
      const semServidor = new ProvedorPixMercadoPago(
        { ...CONFIGURACAO_TESTE.mercadoPago, urlApi: urlFora },
        new RelogioFixo(AGORA),
      );

      await expect(
        semServidor.consultarPagamento('t', '55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });
  });

  describe('validarNotificacao (RNF08)', () => {
    const segredo = CONFIGURACAO_TESTE.mercadoPago.segredoWebhook;
    const validar = (requisicao: Omit<RequisicaoNotificacao, 'corpoBruto'>) =>
      provedor.validarNotificacao({
        ...requisicao,
        corpoBruto: Buffer.alloc(0),
      });
    const assinar = (id: string, req: string, ts: string) =>
      `ts=${ts},v1=${createHmac('sha256', segredo).update(`id:${id};request-id:${req};ts:${ts};`).digest('hex')}`;

    it('assinatura certa de pagamento: devolve o idExterno', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': '55', type: 'order' },
        }),
      ).toEqual({ tipo: 'pagamento', idExterno: '55' });
    });

    it('assinatura certa de outro tipo de notificação: ignorar', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': '55', type: 'merchant_order' },
        }),
      ).toEqual({ tipo: 'ignorar' });
    });

    it('aviso IPN legado (topic, sem data.id): ignorar, mesmo sem assinatura', async () => {
      expect(
        await validar({
          cabecalhos: { 'x-signature': 'ts=1,v1=abc' },
          consulta: { id: '55', topic: 'payment' },
        }),
      ).toEqual({ tipo: 'ignorar' });
    });

    it('notificação de pagamento antiga (type=payment): ignorar', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': '55', type: 'payment' },
        }),
      ).toEqual({ tipo: 'ignorar' });
    });

    it('data.id alfanumérico da order em maiúsculas: assinado em minúsculas (documentação)', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': assinar('ord01abc', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': 'ORD01ABC', type: 'order' },
        }),
      ).toEqual({ tipo: 'pagamento', idExterno: 'ORD01ABC' });
    });

    it('sem o tipo na query: ignorar', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': '55' },
        }),
      ).toEqual({ tipo: 'ignorar' });
    });

    it.each([
      [
        'assinatura errada',
        { 'x-signature': 'ts=1,v1=' + 'a'.repeat(64), 'x-request-id': 'r1' },
        { 'data.id': '55', type: 'order' },
      ],
      ['sem cabeçalhos', {}, { 'data.id': '55', type: 'order' }],
      [
        'sem data.id',
        { 'x-signature': assinar('55', 'r1', '1'), 'x-request-id': 'r1' },
        { type: 'order' },
      ],
      [
        'data.id de outro pagamento',
        { 'x-signature': assinar('55', 'r1', '1'), 'x-request-id': 'r1' },
        { 'data.id': '56', type: 'order' },
      ],
    ])(
      '%s: inválida, mesmo sendo de outro tipo',
      async (_caso, cabecalhos, consulta) => {
        expect(
          await validar({
            cabecalhos,
            consulta: { ...consulta, type: 'merchant_order' },
          }),
        ).toEqual({ tipo: 'invalida' });
      },
    );

    it('aceita cabeçalho e query repetidos, usando o primeiro valor', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': [assinar('55', 'r1', '1')],
            'x-request-id': ['r1'],
          },
          consulta: { 'data.id': ['55'], type: ['order'] },
        }),
      ).toEqual({ tipo: 'pagamento', idExterno: '55' });
    });

    it('valor que não é texto na query: inválida', async () => {
      expect(
        await validar({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': { a: 1 }, type: 'order' },
        }),
      ).toEqual({ tipo: 'invalida' });
    });
  });
});
