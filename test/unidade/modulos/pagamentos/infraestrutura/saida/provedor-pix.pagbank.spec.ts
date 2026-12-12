import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';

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
import { ProvedorPixPagBank } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/provedor-pix.pagbank';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;

const AGORA = new Date('2026-12-10T12:00:00.000Z');
const gravada = (nome: string): unknown =>
  JSON.parse(
    readFileSync(
      join(__dirname, '../../../../../apoio/respostas-pagbank', nome),
      'utf8',
    ),
  );
const ID_PEDIDO = 'ORDE_00000000-0000-0000-0000-000000000001';
const ID_COBRANCA = 'CHAR_00000000-0000-0000-0000-000000000001';

describe('ProvedorPixPagBank contra o servidor HTTP simulado (RF29)', () => {
  let simulado: Simulado;
  let provedor: ProvedorPixPagBank;

  const montar = (tempoLimiteMs?: number) =>
    new ProvedorPixPagBank(
      { ...CONFIGURACAO_TESTE.pagBank, urlApi: simulado.url },
      new RelogioFixo(AGORA),
      tempoLimiteMs,
    );
  const ultima = (): RequisicaoRecebida => simulado.recebidas.at(-1)!;
  const consultaCom = (nome: string) =>
    simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
      status: 200,
      corpo: gravada(nome),
    });

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
  });
  afterAll(() => simulado.fechar());
  beforeEach(() => {
    simulado.limpar();
    provedor = montar();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('monta a autorização do Connect com os três escopos, o estado e o retorno', () => {
    const url = new URL(
      provedor.montarUrlAutorizacao('estado-1', 'http://painel.teste/retorno'),
    );
    expect(url.origin + url.pathname).toBe(
      CONFIGURACAO_TESTE.pagBank.urlAutorizacao,
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'id-pagbank',
      redirect_uri: 'http://painel.teste/retorno',
      scope: 'payments.read payments.create payments.refund',
      state: 'estado-1',
    });
  });

  describe('trocarCodigo', () => {
    it('troca o código com as credenciais da aplicação nos cabeçalhos', async () => {
      simulado.responder('POST', '/oauth2/token', {
        status: 201,
        corpo: gravada('token.json'),
      });
      const credenciais = await provedor.trocarCodigo('codigo-1', 'http://r');
      expect(credenciais).toEqual({
        idConta: 'ACCO_00000000-0000-0000-0000-000000000001',
        tokenAcesso: 'token-acesso-ficticio',
        tokenRenovacao: 'token-renovacao-ficticio',
        expiraEm: new Date(AGORA.getTime() + 31536000 * 1000),
      });
      expect(ultima().cabecalhos['x_client_id']).toBe('id-pagbank');
      expect(ultima().cabecalhos['x_client_secret']).toBe('segredo-pagbank');
      expect(ultima().cabecalhos['authorization']).toBe(
        'Bearer token-plataforma-pagbank',
      );
      expect(ultima().corpo).toEqual({
        grant_type: 'authorization_code',
        code: 'codigo-1',
        redirect_uri: 'http://r',
      });
    });

    it('4xx é código recusado', async () => {
      simulado.responder('POST', '/oauth2/token', { status: 400, corpo: {} });
      await expect(provedor.trocarCodigo('c', 'http://r')).rejects.toThrow(
        CodigoRecusado,
      );
    });

    it.each([300, 500])(
      'o status %i com corpo válido é provedor indisponível',
      async (status) => {
        simulado.responder('POST', '/oauth2/token', {
          status,
          corpo: gravada('token.json'),
        });
        await expect(provedor.trocarCodigo('c', 'http://r')).rejects.toThrow(
          ProvedorIndisponivel,
        );
      },
    );

    it('resposta sem validade ou sem conta é provedor indisponível', async () => {
      simulado.responder('POST', '/oauth2/token', {
        status: 201,
        corpo: { access_token: 'a', refresh_token: 'r', account_id: 'x' },
      });
      await expect(provedor.trocarCodigo('c', 'http://r')).rejects.toThrow(
        ProvedorIndisponivel,
      );
    });
  });

  describe('renovarCredenciais', () => {
    it('renova pelo refresh_token e devolve o novo par', async () => {
      simulado.responder('POST', '/oauth2/refresh', {
        status: 201,
        corpo: gravada('renovacao.json'),
      });
      const novas = await provedor.renovarCredenciais('renovacao-antiga');
      expect(novas.tokenRenovacao).toBe('token-renovacao-novo');
      expect(novas.tokenAcesso).toBe('token-acesso-novo');
      expect(ultima().corpo).toEqual({
        grant_type: 'refresh_token',
        refresh_token: 'renovacao-antiga',
      });
      expect(ultima().cabecalhos['x_client_secret']).toBe('segredo-pagbank');
      expect(ultima().cabecalhos['authorization']).toBe(
        'Bearer token-plataforma-pagbank',
      );
    });

    it('4xx são credenciais recusadas', async () => {
      for (const status of [400, 401]) {
        simulado.responder('POST', '/oauth2/refresh', { status, corpo: {} });
        await expect(provedor.renovarCredenciais('r')).rejects.toThrow(
          CredenciaisRecusadas,
        );
      }
    });
  });

  describe('consultarPagamento', () => {
    it.each([
      ['pedido-pago.json', 'aprovado', 10000],
      ['pedido-pendente.json', 'pendente', 10000],
      ['pedido-estornado.json', 'estornado', 10000],
      ['pedido-cancelado.json', 'outra', 10000],
    ])('%s', async (arquivo, situacao, valor) => {
      consultaCom(arquivo);
      await expect(
        provedor.consultarPagamento('token-loja', ID_PEDIDO),
      ).resolves.toEqual({ situacao, valor });
      expect(ultima().cabecalhos['authorization']).toBe('Bearer token-loja');
      expect(ultima().cabecalhos['x_client_id']).toBeUndefined();
    });

    it('401 recusa as credenciais, 5xx e corpo estranho indisponibilizam', async () => {
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, { status: 401 });
      await expect(provedor.consultarPagamento('t', ID_PEDIDO)).rejects.toThrow(
        CredenciaisRecusadas,
      );
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, { status: 503 });
      await expect(provedor.consultarPagamento('t', ID_PEDIDO)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: { charges: [{ id: 'sem-valor' }] },
      });
      await expect(provedor.consultarPagamento('t', ID_PEDIDO)).rejects.toThrow(
        ProvedorIndisponivel,
      );
    });

    it('S5-14: pedido sem charges ou com lista vazia ainda não foi pago: pendente, valor 0', async () => {
      consultaCom('pedido-sem-cobranca.json');
      await expect(
        provedor.consultarPagamento('t', ID_PEDIDO),
      ).resolves.toEqual({ situacao: 'pendente', valor: 0 });
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: { id: ID_PEDIDO, charges: [] },
      });
      await expect(
        provedor.consultarPagamento('t', ID_PEDIDO),
      ).resolves.toEqual({ situacao: 'pendente', valor: 0 });
    });

    it('cobrança sem resumo de valores: pago vale o valor da cobrança e nada foi devolvido', async () => {
      const cobranca = (status: string) => ({
        id: ID_COBRANCA,
        status,
        amount: { value: 3500 },
      });
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: { charges: [cobranca('PAID')] },
      });
      await expect(
        provedor.consultarPagamento('t', ID_PEDIDO),
      ).resolves.toEqual({ situacao: 'aprovado', valor: 3500 });
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: { charges: [cobranca('CANCELED')] },
      });
      await expect(
        provedor.consultarPagamento('t', ID_PEDIDO),
      ).resolves.toEqual({ situacao: 'outra', valor: 3500 });
    });

    it('S5-14: com várias cobranças vale a de PIX', async () => {
      const pedido = gravada('pedido-pago.json') as {
        charges: Record<string, unknown>[];
      };
      pedido.charges.unshift({
        id: 'CHAR_cartao',
        status: 'DECLINED',
        amount: { value: 500 },
        payment_method: { type: 'CREDIT_CARD' },
      });
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: pedido,
      });
      await expect(
        provedor.consultarPagamento('t', ID_PEDIDO),
      ).resolves.toEqual({ situacao: 'aprovado', valor: 10000 });
    });

    it('tempo esgotado é provedor indisponível', async () => {
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: gravada('pedido-pago.json'),
        esperaMs: 200,
      });
      await expect(
        montar(20).consultarPagamento('t', ID_PEDIDO),
      ).rejects.toThrow(ProvedorIndisponivel);
    });

    it('o log não leva o identificador, o token nem o corpo', async () => {
      const aviso = jest.spyOn(Logger.prototype, 'warn');
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, { status: 400 });
      await expect(
        provedor.consultarPagamento('token-secreto', ID_PEDIDO),
      ).rejects.toThrow(ProvedorIndisponivel);
      expect(aviso).toHaveBeenCalledWith(
        'PagBank respondeu 400 em GET /orders/{id}',
      );
    });
  });

  describe('estornar', () => {
    const cancelar = (resposta: { status: number; corpo?: unknown }) =>
      simulado.responder('POST', `/charges/${ID_COBRANCA}/cancel`, resposta);

    it('cancela a cobrança com o valor pago', async () => {
      consultaCom('pedido-pago.json');
      cancelar({ status: 201, corpo: gravada('cancelamento.json') });
      await provedor.estornar('token-loja', ID_PEDIDO);
      expect(ultima().metodo).toBe('POST');
      expect(ultima().corpo).toEqual({ amount: { value: 10000 } });
      expect(ultima().cabecalhos['authorization']).toBe('Bearer token-loja');
    });

    it('já estornado é sucesso sem cancelar de novo', async () => {
      consultaCom('pedido-estornado.json');
      await provedor.estornar('t', ID_PEDIDO);
      expect(simulado.recebidas).toHaveLength(1);
    });

    it.each([300, 409])('o status %i é estorno recusado', async (status) => {
      consultaCom('pedido-pago.json');
      cancelar({ status, corpo: {} });
      await expect(provedor.estornar('t', ID_PEDIDO)).rejects.toThrow(
        EstornoRecusado,
      );
    });

    it('devolve só o que falta quando parte já foi estornada', async () => {
      await restante(4000, 6000);
      await restante(9999, 1);
    });

    const restante = async (estornado: number, esperado: number) => {
      const pedido = gravada('pedido-pago.json') as {
        charges: { amount: { summary: { refunded: number } } }[];
      };
      pedido.charges[0].amount.summary.refunded = estornado;
      simulado.responder('GET', `/orders/${ID_PEDIDO}`, {
        status: 200,
        corpo: pedido,
      });
      cancelar({ status: 201 });
      await provedor.estornar('t', ID_PEDIDO);
      expect(ultima().corpo).toEqual({ amount: { value: esperado } });
    };

    it('401 no cancelamento recusa as credenciais', async () => {
      consultaCom('pedido-pago.json');
      cancelar({ status: 401 });
      await expect(provedor.estornar('t', ID_PEDIDO)).rejects.toThrow(
        CredenciaisRecusadas,
      );
    });
  });

  describe('estornar sem cobrança paga', () => {
    it('pedido sem cobrança: estorno recusado, sem chamar o cancel', async () => {
      consultaCom('pedido-sem-cobranca.json');
      await expect(provedor.estornar('t', ID_PEDIDO)).rejects.toThrow(
        EstornoRecusado,
      );
      expect(simulado.recebidas).toHaveLength(1);
    });
  });

  describe('criarCobranca (POST /orders com qr_codes)', () => {
    const CPF = '52998224725';
    const cobranca = {
      valor: 3500,
      descricao: 'Pedido na Lanche Ana',
      referencia: 'chave-do-pedido',
      chaveIdempotencia: 'chave-do-pedido-3500',
      expiraEm: new Date('2026-12-10T12:30:00.000Z'),
      cpfPagador: CPF,
      nomePagador: 'Maria da Silva',
    };
    const criar = (resposta: {
      status: number;
      corpo?: unknown;
      esperaMs?: number;
    }) => simulado.responder('POST', '/orders', resposta);

    it('envia customer com nome do checkout, tax_id e e-mail fixo, sem telefone nem endereço, e devolve id e Copia e Cola', async () => {
      criar({ status: 201, corpo: gravada('pedido-criado.json') });

      expect(await provedor.criarCobranca('token-loja', cobranca)).toEqual({
        idExterno: ID_PEDIDO,
        copiaECola: '00020126ficticio6304ABCD',
      });
      expect(ultima().cabecalhos['authorization']).toBe('Bearer token-loja');
      expect(ultima().corpo).toEqual({
        reference_id: 'chave-do-pedido',
        customer: {
          name: 'Maria da Silva',
          tax_id: CPF,
          email: 'pagador@projetolanche.local',
        },
        items: [
          { name: 'Pedido na Lanche Ana', quantity: 1, unit_amount: 3500 },
        ],
        qr_codes: [
          {
            amount: { value: 3500 },
            expiration_date: '2026-12-10T09:31:00-03:00',
          },
        ],
        notification_urls: [CONFIGURACAO_TESTE.pagBank.urlNotificacao],
      });
    });

    it('sem CPF é erro de programação: lança sem chamar o PagBank', async () => {
      await expect(
        provedor.criarCobranca('t', { ...cobranca, cpfPagador: null }),
      ).rejects.toThrow('CPF do pagador');
      expect(simulado.recebidas).toEqual([]);
    });

    it('4xx registra só code e parameter_name, sem description nem nome (R5-8)', async () => {
      const aviso = jest.spyOn(Logger.prototype, 'warn');
      criar({
        status: 400,
        corpo: {
          error_messages: [
            {
              code: '40001',
              parameter_name: 'customer.name',
              description: 'Maria da Silva',
            },
            { code: 40002, description: 'x' },
            'lixo',
          ],
        },
      });
      await expect(provedor.criarCobranca('t', cobranca)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      expect(aviso).toHaveBeenCalledWith(
        'PagBank respondeu 400 em POST /orders [{"code":"40001","parameter_name":"customer.name"},{"code":40002}]',
      );
      expect(JSON.stringify(aviso.mock.calls)).not.toContain('Maria');
    });

    it('401 recusa as credenciais', async () => {
      criar({ status: 401 });
      await expect(provedor.criarCobranca('t', cobranca)).rejects.toThrow(
        CredenciaisRecusadas,
      );
    });

    it('4xx de validação, 5xx, tempo esgotado e resposta fora do formato: indisponível, sem CPF nem corpo no log', async () => {
      const aviso = jest.spyOn(Logger.prototype, 'warn');
      criar({ status: 400, corpo: { error_messages: [{ description: CPF }] } });
      await expect(provedor.criarCobranca('t', cobranca)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      expect(aviso).toHaveBeenCalledWith(
        'PagBank respondeu 400 em POST /orders',
      );
      expect(JSON.stringify(aviso.mock.calls)).not.toContain('Maria');
      criar({ status: 503 });
      await expect(provedor.criarCobranca('t', cobranca)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      criar({ status: 201, corpo: { id: ID_PEDIDO, qr_codes: [] } });
      await expect(provedor.criarCobranca('t', cobranca)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      criar({
        status: 201,
        corpo: gravada('pedido-criado.json'),
        esperaMs: 200,
      });
      await expect(montar(20).criarCobranca('t', cobranca)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      expect(JSON.stringify(aviso.mock.calls)).not.toContain(CPF);
    });
  });

  describe('validarNotificacao (R5-6: sem assinatura, o id aponta a reconsulta)', () => {
    const requisicao = (corpo: string, cabecalhos = {}) => ({
      cabecalhos,
      consulta: {},
      corpoBruto: Buffer.from(corpo),
    });

    it('com o id do pedido: reconsultar, sem ler o cabeçalho de assinatura', async () => {
      await expect(
        provedor.validarNotificacao(
          requisicao(`{"id":"${ID_PEDIDO}","charges":[]}`, {
            'x-payload-signature': 'qualquer',
          }),
        ),
      ).resolves.toEqual({ tipo: 'reconsultar', idExterno: ID_PEDIDO });
    });

    it.each(['{"id":"outra-coisa"}', '{}', 'não é json', ''])(
      'sem id de pedido ou corpo ilegível (%s): ignorar, nunca invalida',
      async (corpo) => {
        await expect(
          provedor.validarNotificacao(requisicao(corpo)),
        ).resolves.toEqual({ tipo: 'ignorar' });
      },
    );
  });
});
