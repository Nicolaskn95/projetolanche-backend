import { createHmac } from 'node:crypto';

import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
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
      'http://api.publica.teste',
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
      expiraEm: new Date('2026-11-21T12:15:00.000Z'),
    };
    const sucesso = {
      status: 201,
      corpo: {
        id: 123456789,
        status: 'pending',
        date_of_expiration: '2026-11-21T09:15:00.000-03:00',
        point_of_interaction: {
          transaction_data: { qr_code: '000201copiaecola' },
        },
      },
    };

    it('cria a cobrança PIX e devolve id, Copia e Cola e a validade do provedor', async () => {
      simulado.responder('POST', '/v1/payments', sucesso);

      expect(await provedor.criarCobranca('APP_USR-loja', cobranca)).toEqual({
        idExterno: '123456789',
        copiaECola: '000201copiaecola',
        expiraEm: new Date('2026-11-21T12:15:00.000Z'),
      });
    });

    it('envia o token da loja, a idempotência, o valor em reais, a notificação e só o e-mail fixo do pagador (RF04, RNF09)', async () => {
      simulado.responder('POST', '/v1/payments', sucesso);

      await provedor.criarCobranca('APP_USR-loja', cobranca);

      expect(ultima().cabecalhos['authorization']).toBe('Bearer APP_USR-loja');
      expect(ultima().cabecalhos['x-idempotency-key']).toBe(
        'chave-do-pedido-1999',
      );
      expect(ultima().corpo).toEqual({
        transaction_amount: 19.99,
        description: 'Pedido na Lanche Ana',
        payment_method_id: 'pix',
        payer: { email: 'pagador@projetolanche.local' },
        notification_url:
          'http://api.publica.teste/api/webhooks/pix/mercado-pago',
        external_reference: 'chave-do-pedido',
        date_of_expiration: '2026-11-21T12:15:00.000+00:00',
      });
    });

    it.each([401, 403])(
      'token recusado (%i): CredenciaisRecusadas',
      async (status) => {
        simulado.responder('POST', '/v1/payments', { status, corpo: {} });

        await expect(
          provedor.criarCobranca('t', cobranca),
        ).rejects.toBeInstanceOf(CredenciaisRecusadas);
      },
    );

    it('5xx: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/payments', { status: 500 });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it.each([
      [
        'sem o Copia e Cola',
        { id: 1, date_of_expiration: '2026-11-21T09:15:00.000-03:00' },
      ],
      [
        'com validade ilegível',
        {
          id: 1,
          date_of_expiration: 'amanhã',
          point_of_interaction: { transaction_data: { qr_code: 'x' } },
        },
      ],
    ])('resposta %s: ProvedorIndisponivel', async (_caso, corpo) => {
      simulado.responder('POST', '/v1/payments', { status: 201, corpo });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('resposta que não é JSON: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/payments', {
        status: 201,
        texto: '<html>',
      });

      await expect(
        provedor.criarCobranca('t', cobranca),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });
  });

  describe('consultarPagamento', () => {
    it.each([
      ['approved', 'aprovado'],
      ['pending', 'pendente'],
      ['in_process', 'pendente'],
      ['refunded', 'estornado'],
      ['rejected', 'outra'],
    ])(
      'status %s vira %s, com o valor em centavos',
      async (status, situacao) => {
        simulado.responder('GET', '/v1/payments/55', {
          status: 200,
          corpo: { status, transaction_amount: 19.99 },
        });

        expect(await provedor.consultarPagamento('APP_USR-loja', '55')).toEqual(
          {
            situacao,
            valor: 1999,
          },
        );
        expect(ultima().cabecalhos['authorization']).toBe(
          'Bearer APP_USR-loja',
        );
      },
    );

    it.each([401, 403])(
      'token recusado (%i): CredenciaisRecusadas',
      async (status) => {
        simulado.responder('GET', '/v1/payments/55', { status, corpo: {} });

        await expect(
          provedor.consultarPagamento('t', '55'),
        ).rejects.toBeInstanceOf(CredenciaisRecusadas);
      },
    );

    it('resposta 300 com corpo válido não é sucesso: ProvedorIndisponivel', async () => {
      simulado.responder('GET', '/v1/payments/55', {
        status: 300,
        corpo: { status: 'approved', transaction_amount: 1 },
      });

      await expect(
        provedor.consultarPagamento('t', '55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });

    it('pagamento inexistente (404): ProvedorIndisponivel, resposta fora do esperado', async () => {
      simulado.responder('GET', '/v1/payments/55', { status: 404, corpo: {} });

      await expect(
        provedor.consultarPagamento('t', '55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });
  });

  describe('estornar', () => {
    it('estorno integral: corpo vazio, token da loja e idempotência do estorno', async () => {
      simulado.responder('POST', '/v1/payments/55/refunds', {
        status: 201,
        corpo: { id: 1 },
      });

      await provedor.estornar('APP_USR-loja', '55', 'estorno-abc');

      expect(ultima().corpo).toEqual({});
      expect(ultima().cabecalhos['authorization']).toBe('Bearer APP_USR-loja');
      expect(ultima().cabecalhos['x-idempotency-key']).toBe('estorno-abc');
    });

    it('pagamento já estornado conta como sucesso', async () => {
      simulado.responder('POST', '/v1/payments/55/refunds', {
        status: 404,
        corpo: { message: 'Charge-already-refunded', cause: [{ code: 4296 }] },
      });

      await expect(provedor.estornar('t', '55', 'e')).resolves.toBeUndefined();
    });

    it('outra recusa do provedor: EstornoRecusado', async () => {
      simulado.responder('POST', '/v1/payments/55/refunds', {
        status: 400,
        corpo: { message: 'saldo insuficiente', cause: [{ code: 2000 }] },
      });

      await expect(provedor.estornar('t', '55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );
    });

    it('recusa sem corpo no formato conhecido: EstornoRecusado', async () => {
      simulado.responder('POST', '/v1/payments/55/refunds', {
        status: 400,
        texto: 'x',
      });

      await expect(provedor.estornar('t', '55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );
    });

    it.each([401, 403])(
      'token recusado (%i): CredenciaisRecusadas',
      async (status) => {
        simulado.responder('POST', '/v1/payments/55/refunds', {
          status,
          corpo: {},
        });

        await expect(provedor.estornar('t', '55', 'e')).rejects.toBeInstanceOf(
          CredenciaisRecusadas,
        );
      },
    );

    it('300 e 500 são fora do sucesso: EstornoRecusado e ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/payments/55/refunds', {
        status: 300,
        corpo: {},
      });
      await expect(provedor.estornar('t', '55', 'e')).rejects.toBeInstanceOf(
        EstornoRecusado,
      );

      simulado.responder('POST', '/v1/payments/55/refunds', { status: 500 });
      await expect(provedor.estornar('t', '55', 'e')).rejects.toBeInstanceOf(
        ProvedorIndisponivel,
      );
    });

    it('5xx: ProvedorIndisponivel', async () => {
      simulado.responder('POST', '/v1/payments/55/refunds', { status: 502 });

      await expect(provedor.estornar('t', '55', 'e')).rejects.toBeInstanceOf(
        ProvedorIndisponivel,
      );
    });
  });

  describe('tempo esgotado e erro de rede', () => {
    it('resposta mais lenta que o limite: ProvedorIndisponivel', async () => {
      simulado.responder('GET', '/v1/payments/55', {
        status: 200,
        corpo: { status: 'approved', transaction_amount: 1 },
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
        'http://api.publica.teste',
        new RelogioFixo(AGORA),
      );

      await expect(
        semServidor.consultarPagamento('t', '55'),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });
  });

  describe('validarNotificacao (RNF08)', () => {
    const segredo = CONFIGURACAO_TESTE.mercadoPago.segredoWebhook;
    const assinar = (id: string, req: string, ts: string) =>
      `ts=${ts},v1=${createHmac('sha256', segredo).update(`id:${id};request-id:${req};ts:${ts};`).digest('hex')}`;

    it('assinatura certa de pagamento: devolve o idExterno', () => {
      expect(
        provedor.validarNotificacao({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': '55', type: 'payment' },
        }),
      ).toEqual({ tipo: 'pagamento', idExterno: '55' });
    });

    it('assinatura certa de outro tipo de notificação: ignorar', () => {
      expect(
        provedor.validarNotificacao({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': '55', type: 'merchant_order' },
        }),
      ).toEqual({ tipo: 'ignorar' });
    });

    it('sem o tipo na query: ignorar', () => {
      expect(
        provedor.validarNotificacao({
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
        { 'data.id': '55', type: 'payment' },
      ],
      ['sem cabeçalhos', {}, { 'data.id': '55', type: 'payment' }],
      [
        'sem data.id',
        { 'x-signature': assinar('55', 'r1', '1'), 'x-request-id': 'r1' },
        { type: 'payment' },
      ],
      [
        'data.id de outro pagamento',
        { 'x-signature': assinar('55', 'r1', '1'), 'x-request-id': 'r1' },
        { 'data.id': '56', type: 'payment' },
      ],
    ])(
      '%s: inválida, mesmo sendo de outro tipo',
      (_caso, cabecalhos, consulta) => {
        expect(
          provedor.validarNotificacao({
            cabecalhos,
            consulta: { ...consulta, type: 'merchant_order' },
          }),
        ).toEqual({ tipo: 'invalida' });
      },
    );

    it('aceita cabeçalho e query repetidos, usando o primeiro valor', () => {
      expect(
        provedor.validarNotificacao({
          cabecalhos: {
            'x-signature': [assinar('55', 'r1', '1')],
            'x-request-id': ['r1'],
          },
          consulta: { 'data.id': ['55'], type: ['payment'] },
        }),
      ).toEqual({ tipo: 'pagamento', idExterno: '55' });
    });

    it('valor que não é texto na query: inválida', () => {
      expect(
        provedor.validarNotificacao({
          cabecalhos: {
            'x-signature': assinar('55', 'r1', '1'),
            'x-request-id': 'r1',
          },
          consulta: { 'data.id': { a: 1 }, type: 'payment' },
        }),
      ).toEqual({ tipo: 'invalida' });
    });
  });
});
