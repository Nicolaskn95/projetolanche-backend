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
        corpo: { charges: [] },
      });
      await expect(provedor.consultarPagamento('t', ID_PEDIDO)).rejects.toThrow(
        ProvedorIndisponivel,
      );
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

  it('as partes que dependem de decisão do dono recusam em vez de inventar', async () => {
    await expect(provedor.criarCobranca()).rejects.toThrow('tax_id');
    await expect(provedor.validarNotificacao()).resolves.toEqual({
      tipo: 'invalida',
    });
  });
});
