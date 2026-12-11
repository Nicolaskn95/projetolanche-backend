import { createHmac } from 'node:crypto';

import { getQueueToken } from '@nestjs/bullmq';
import { Logger, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cargaPedidoPainelSchema,
  cargaPedidoPublicoSchema,
  confirmacaoWebhookSchema,
  listaPedidosPainelSchema,
  respostaErroSchema,
} from '../../../../../../src/contratos';
import {
  lerConfiguracao,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import {
  CIFRADOR,
  type Cifrador,
} from '../../../../../../src/compartilhado/criptografia/cifrador.porta';
import { FILA_ESTORNOS_PIX } from '../../../../../../src/compartilhado/filas/filas';
import {
  EMISSOR_TEMPO_REAL,
  type EmissorTempoReal,
} from '../../../../../../src/compartilhado/tempo-real/emissor-tempo-real.porta';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import {
  FILA_NOTIFICACOES_PIX,
  type FilaNotificacoesPix,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/fila-notificacoes-pix.porta';
import { CATALOGO_PROVEDORES_PIX } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/catalogo-provedores-pix.porta';
import { ProvedorIndisponivel } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import {
  REPOSITORIO_PAGAMENTOS,
  type RepositorioPagamentos,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import type { PagamentoPixNovo } from '../../../../../../src/modulos/pagamentos/dominio/pagamento-pix';
import { MODELO_CONFIGURACOES_PLATAFORMA } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/configuracoes-plataforma.esquema';
import {
  MODELO_PAGAMENTOS,
  type DocumentoPagamento,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/pagamentos.esquema';
import { ConfirmarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/confirmar-pagamento-pix.caso-de-uso';
import { ProcessarNotificacaoPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/processar-notificacao-pagamento-pix.caso-de-uso';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import { MODELO_CONTADORES } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/contadores.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { ProvedorPixFalso } from '../../../../../apoio/provedor-pix.falso';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import {
  ITEM_DE_TESTE,
  pedidoDeTeste,
} from '../../../../../apoio/pedido-de-teste';

const ROTA = '/api/webhooks/pix/mercado-pago';
const ID_EXTERNO = '555';
const COBRADO = 3500;
const CRIADO = new Date('2026-11-21T22:00:00.000Z');
const PAGAMENTO_NO_PROVEDOR = `/v1/orders/${ID_EXTERNO}`;
const APROVADO = {
  status: 'processed',
  status_detail: 'accredited',
  total_amount: '35.00',
};

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;
type Lojas = Model<{
  slug: string;
  provedorPix: Record<string, unknown> | null;
}>;
type Situacao = 'aguardando_pagamento' | 'cancelado';

/** O pagamento e o pedido de uma loja: o que o teste semeia e consulta. */
interface Cobranca {
  readonly tenantId: TenantId;
  readonly pedidoId: string;
  readonly pagamentoId: string;
}

describe('webhook do PIX e confirmação do pagamento (aplicação inteira, MongoDB, Redis e Mercado Pago simulado; seção 11.17)', () => {
  let app: INestApplication<App>;
  let simulado: Simulado;
  let configuracao: Configuracao;
  let painel: ReturnType<typeof clientePainel>;
  let lojas: Lojas;
  let cifrador: Cifrador;
  let repositorioPagamentos: RepositorioPagamentos;
  let repositorioPedidos: RepositorioPedidos;
  let filaNotificacoes: FilaNotificacoesPix;
  let processar: ProcessarNotificacaoPagamentoPix;
  let emissor: EmissorTempoReal;
  let emitir: jest.SpyInstance<void, Parameters<EmissorTempoReal['emitir']>>;
  let filaEstornos: Queue;
  let tokenAna: string;
  let ana: TenantId;
  let beto: TenantId;
  let numeroSemeado = 0;

  const modelo = <D>(nome: string) =>
    app.get<Model<D>>(getModelToken(nome), { strict: false });
  const pagamentos = () => modelo<DocumentoPagamento>(MODELO_PAGAMENTOS);
  const pedidos = () => modelo<DocumentoPedido>(MODELO_PEDIDOS);

  const assinar = (
    idDados: string,
    idRequisicao = 'req-1',
    ts = '1700000000',
  ) =>
    createHmac('sha256', configuracao.mercadoPago.segredoWebhook)
      .update(`id:${idDados};request-id:${idRequisicao};ts:${ts};`)
      .digest('hex');

  /** Notificação do Mercado Pago, assinada como ele assina, salvo o que o teste estragar. */
  function notificar(
    consulta: Record<string, string> = {
      'data.id': ID_EXTERNO,
      type: 'order',
    },
    cabecalhos: Record<string, string> = {},
  ) {
    const padrao: Record<string, string> = {
      'x-request-id': 'req-1',
      'x-signature': `ts=1700000000,v1=${assinar(consulta['data.id'] ?? '')}`,
    };
    return request(app.getHttpServer())
      .post(ROTA)
      .query(consulta)
      .set({ ...padrao, ...cabecalhos })
      .send({ action: 'order.processed', data: { id: ID_EXTERNO } });
  }

  async function idDaLoja(slug: string): Promise<TenantId> {
    return tenantIdDe(String((await lojas.findOne({ slug }).lean())?._id));
  }

  async function conectar(tenantId: TenantId, token: string): Promise<void> {
    await lojas.updateOne(
      { _id: tenantId },
      {
        $set: {
          provedorPix: {
            provedor: 'mercado_pago',
            idConta: '998877',
            tokenAcessoCifrado: cifrador.cifrar(token),
            tokenRenovacaoCifrado: cifrador.cifrar('TG-renovacao'),
            expiraEm: new Date('2027-05-20T00:00:00.000Z'),
            conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
            credenciaisRecusadasEm: null,
          },
        },
      },
    );
  }

  /** Um pedido PIX da loja e o pagamento dele, como a criação do pedido os deixa (seção 11.16). */
  async function semear(
    tenantId: TenantId,
    {
      idExterno = ID_EXTERNO,
      status = 'aguardando_pagamento',
      situacao = 'pendente',
    }: {
      idExterno?: string;
      status?: Situacao;
      situacao?: DocumentoPagamento['situacao'];
    } = {},
  ): Promise<Cobranca> {
    numeroSemeado += 1;
    const {
      id: _id,
      criadoEm: _criadoEm,
      ...novo
    } = pedidoDeTeste({
      numero: numeroSemeado,
      clienteId: 'dddddddddddddddddddddddd',
      itens: [{ ...ITEM_DE_TESTE, produtoId: 'eeeeeeeeeeeeeeeeeeeeeeee' }],
      formaPagamento: 'pix',
      total: COBRADO,
      status,
      historicoStatus: [{ status: 'aguardando_pagamento', em: CRIADO }],
      tokenAcompanhamento: `T${numeroSemeado}`.padEnd(43, 'x'),
      chaveIdempotencia: `chave-${numeroSemeado}`,
    });
    const pedido = await repositorioPedidos.inserir(tenantId, novo);
    const pagamento: PagamentoPixNovo = {
      pedidoId: pedido.id,
      provedor: 'mercado_pago',
      idConta: '998877',
      idExterno,
      copiaECola: '00020126580014br.gov.bcb.pix-secreto',
      expiraEm: new Date('2026-11-21T22:15:00.000Z'),
      valor: COBRADO,
    };
    await repositorioPagamentos.inserir(tenantId, pagamento);
    const gravado = await repositorioPagamentos.buscarPorPedido(
      tenantId,
      pedido.id,
    );
    if (situacao !== 'pendente') {
      await pagamentos().updateOne({ idExterno }, { $set: { situacao } });
    }
    return { tenantId, pedidoId: pedido.id, pagamentoId: gravado!.id };
  }

  const situacaoDoPagamento = async ({ pagamentoId }: Cobranca) =>
    (await pagamentos().findById(pagamentoId).lean())?.situacao;
  const pedidoDe = async ({ pedidoId }: Cobranca) =>
    (await pedidos().findById(pedidoId).lean())!;
  const vezesNovo = async (cobranca: Cobranca) =>
    (await pedidoDe(cobranca)).historicoStatus.filter(
      (h) => h.status === 'novo',
    ).length;
  const executar = (idExterno = ID_EXTERNO) =>
    processar.executar({ provedor: 'mercado_pago', idExterno });
  const emitidos = (nome: string) =>
    emitir.mock.calls.filter((chamada) => chamada[2] === nome);

  async function esperar(condicao: () => Promise<boolean>): Promise<void> {
    const limite = Date.now() + 8000;
    while (!(await condicao())) {
      if (Date.now() > limite) throw new Error('A condição não veio a tempo.');
      await new Promise((resolver) => setTimeout(resolver, 50));
    }
  }

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
    const base = lerConfiguracao(process.env);
    configuracao = {
      ...base,
      mercadoPago: { ...base.mercadoPago, urlApi: simulado.url },
    };
    app = await subirAplicacao(configuracao);
    painel = clientePainel(app);
    await painel.limpar(MODELO_PEDIDOS, MODELO_PAGAMENTOS, MODELO_CONTADORES);
    lojas = modelo(MODELO_LOJAS);
    cifrador = app.get(CIFRADOR, { strict: false });
    repositorioPagamentos = app.get(REPOSITORIO_PAGAMENTOS, { strict: false });
    repositorioPedidos = app.get(REPOSITORIO_PEDIDOS, { strict: false });
    filaNotificacoes = app.get(FILA_NOTIFICACOES_PIX, { strict: false });
    processar = app.get(ProcessarNotificacaoPagamentoPix, { strict: false });
    emissor = app.get(EMISSOR_TEMPO_REAL, { strict: false });
    filaEstornos = app.get(getQueueToken(FILA_ESTORNOS_PIX), { strict: false });
    tokenAna = await painel.cadastrar('webhook-ana');
    await painel.cadastrar('webhook-beto');
    ana = await idDaLoja('lanche-webhook-ana');
    beto = await idDaLoja('lanche-webhook-beto');
    await pedidos().init();
    await pagamentos().init();
  });

  beforeEach(async () => {
    await pedidos().deleteMany({});
    await pagamentos().deleteMany({});
    await modelo<object>(MODELO_CONFIGURACOES_PLATAFORMA).deleteMany({});
    await filaEstornos.obliterate({ force: true });
    // O consumidor desta mesma aplicação leva o job de estorno assim que ele entra (e, sem
    // removeOnFail, o remove ao concluir): com a fila pausada o job fica à espera e o count é fixo.
    await filaEstornos.pause();
    await conectar(ana, 'APP_USR-ana');
    await conectar(beto, 'APP_USR-beto');
    simulado.limpar();
    simulado.responder('GET', PAGAMENTO_NO_PROVEDOR, {
      status: 200,
      corpo: APROVADO,
    });
    emitir = jest.spyOn(emissor, 'emitir');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await modelo<object>(MODELO_CONFIGURACOES_PLATAFORMA).deleteMany({});
    await filaEstornos.obliterate({ force: true });
    await app.close();
    await simulado.fechar();
  });

  describe('rota (RNF08, RNF02)', () => {
    function espioes() {
      return [
        jest.spyOn(repositorioPagamentos, 'buscarPorPedido'),
        jest.spyOn(repositorioPagamentos, 'buscarPorIdExternoDaNotificacao'),
        jest.spyOn(repositorioPagamentos, 'mudarSituacao'),
        jest.spyOn(repositorioPedidos, 'buscar'),
        jest.spyOn(repositorioPedidos, 'mudarStatus'),
      ];
    }

    it.each([
      ['sem assinatura', {}, { 'x-signature': '' }],
      ['sem x-request-id', {}, { 'x-request-id': '' }],
      ['com assinatura errada', {}, { 'x-signature': 'ts=1700000000,v1=abcd' }],
      [
        'assinada com outro segredo',
        {},
        {
          'x-signature': `ts=1700000000,v1=${createHmac('sha256', 'outro').update(`id:${ID_EXTERNO};request-id:req-1;ts:1700000000;`).digest('hex')}`,
        },
      ],
      ['sem data.id', { type: 'order' }, {}],
    ])(
      'notificação %s: ASSINATURA_WEBHOOK_INVALIDA, sem ler o banco nem enfileirar',
      async (_caso, consulta, cabecalhos) => {
        const lidos = espioes();
        const enfileirar = jest.spyOn(filaNotificacoes, 'enfileirar');

        const resposta = await notificar(
          Object.keys(consulta).length === 0 ? undefined : consulta,
          cabecalhos,
        );

        const erro = erroDa(resposta, 401, 'ASSINATURA_WEBHOOK_INVALIDA');
        expect(respostaErroSchema.parse(resposta.body)).toEqual(erro);
        expect(enfileirar).not.toHaveBeenCalled();
        expect(lidos.map((espiao) => espiao.mock.calls.length)).toEqual([
          0, 0, 0, 0, 0,
        ]);
        expect(simulado.recebidas).toEqual([]);
      },
    );

    it('aviso IPN legado (?id&topic): 200, sem enfileirar nem consultar o provedor', async () => {
      const enfileirar = jest.spyOn(filaNotificacoes, 'enfileirar');

      const resposta = await notificar({ id: ID_EXTERNO, topic: 'payment' });

      expect(resposta.status).toBe(200);
      expect(confirmacaoWebhookSchema.parse(resposta.body)).toEqual({
        recebido: true,
      });
      expect(enfileirar).not.toHaveBeenCalled();
      expect(simulado.recebidas).toEqual([]);
    });

    it('válida e de outro tipo: 200, sem enfileirar', async () => {
      const enfileirar = jest.spyOn(filaNotificacoes, 'enfileirar');

      const resposta = await notificar({
        'data.id': ID_EXTERNO,
        type: 'merchant_order',
      });

      expect(resposta.status).toBe(200);
      expect(confirmacaoWebhookSchema.parse(resposta.body)).toEqual({
        recebido: true,
      });
      expect(enfileirar).not.toHaveBeenCalled();
    });

    it('válida de pagamento: 200 e enfileira { provedor, idExterno }, sem esperar o processamento', async () => {
      const enfileirar = jest
        .spyOn(filaNotificacoes, 'enfileirar')
        .mockResolvedValue();

      const resposta = await notificar();

      expect(resposta.status).toBe(200);
      expect(confirmacaoWebhookSchema.parse(resposta.body)).toEqual({
        recebido: true,
      });
      expect(enfileirar).toHaveBeenCalledWith({
        provedor: 'mercado_pago',
        idExterno: ID_EXTERNO,
      });
    });

    it('fila fora do ar: ERRO_INTERNO, para o provedor tentar de novo', async () => {
      jest
        .spyOn(filaNotificacoes, 'enfileirar')
        .mockRejectedValue(new Error('Redis fora'));

      erroDa(await notificar(), 500, 'ERRO_INTERNO');
    });

    it('S5-3: a rota do PagBank entrega ao adaptador os bytes exatos do corpo (rawBody) e enfileira com o provedor da rota', async () => {
      const pagbank = new ProvedorPixFalso('pagbank');
      pagbank.aoValidar = () => ({ tipo: 'pagamento', idExterno: 'ORDE_1' });
      jest
        .spyOn(app.get(CATALOGO_PROVEDORES_PIX, { strict: false }), 'obter')
        .mockReturnValue(pagbank);
      const enfileirar = jest
        .spyOn(filaNotificacoes, 'enfileirar')
        .mockResolvedValue();
      const bruto = '{ "id":"ORDE_1",  "x": 1 }';

      const resposta = await request(app.getHttpServer())
        .post('/api/webhooks/pix/pagbank')
        .set('content-type', 'application/json')
        .set('x-payload-signature', 'assinatura')
        .send(bruto);

      expect(resposta.status).toBe(200);
      expect(pagbank.notificacoes).toHaveLength(1);
      expect(
        Buffer.from(pagbank.notificacoes[0].corpoBruto).toString('utf8'),
      ).toBe(bruto);
      expect(enfileirar).toHaveBeenCalledWith({
        provedor: 'pagbank',
        idExterno: 'ORDE_1',
      });
    });

    describe('PagBank sem assinatura: reconsulta (R5-6, S5-15)', () => {
      const ID_PAGBANK = 'ORDE_00000000-0000-0000-0000-0000000000a1';
      const enviarPagBank = (corpo: string) =>
        request(app.getHttpServer())
          .post('/api/webhooks/pix/pagbank')
          .set('content-type', 'application/json')
          .send(corpo);

      it('id de pagamento registrado: 200 e enfileira { provedor: pagbank, idExterno }', async () => {
        await repositorioPagamentos.inserir(ana, {
          pedidoId: 'cccccccccccccccccccccccc',
          provedor: 'pagbank',
          idConta: 'ACCO_1',
          idExterno: ID_PAGBANK,
          copiaECola: 'copia',
          expiraEm: new Date('2026-11-21T22:15:00.000Z'),
          valor: COBRADO,
        });
        const enfileirar = jest
          .spyOn(filaNotificacoes, 'enfileirar')
          .mockResolvedValue();

        const resposta = await enviarPagBank(`{"id":"${ID_PAGBANK}"}`);

        expect(resposta.status).toBe(200);
        expect(resposta.body).toEqual({ recebido: true });
        expect(enfileirar).toHaveBeenCalledWith({
          provedor: 'pagbank',
          idExterno: ID_PAGBANK,
        });
      });

      it.each([
        ['id desconhecido', `{"id":"${ID_PAGBANK}"}`],
        ['sem id', '{"reference_id":"x"}'],
        ['corpo sem id de pedido do PagBank', '{"id":"nao-e-pedido"}'],
      ])(
        '%s: 200, sem job, sem consultar o PagBank e sem o id no log',
        async (_caso, corpo) => {
          const enfileirar = jest.spyOn(filaNotificacoes, 'enfileirar');
          const registros = (['log', 'warn', 'error'] as const).map((nivel) =>
            jest.spyOn(Logger.prototype, nivel),
          );

          const resposta = await enviarPagBank(corpo);

          expect(resposta.status).toBe(200);
          expect(resposta.body).toEqual({ recebido: true });
          expect(enfileirar).not.toHaveBeenCalled();
          expect(simulado.recebidas).toEqual([]);
          expect(
            JSON.stringify(registros.map((r) => r.mock.calls)),
          ).not.toContain(ID_PAGBANK);
        },
      );
    });
  });

  describe('RF10: do webhook ao pedido novo (fila de verdade)', () => {
    it('pagar o PIX muda o pedido para Novo e o marca como pago, sem ação do lojista', async () => {
      const cobranca = await semear(ana);

      expect((await notificar()).status).toBe(200);
      await esperar(async () => (await pedidoDe(cobranca)).status === 'novo');

      const pedido = await pedidoDe(cobranca);
      expect(pedido.historicoStatus).toEqual([
        { status: 'aguardando_pagamento', em: CRIADO },
        { status: 'novo', em: expect.any(Date) as Date },
      ]);
      const pagamento = await pagamentos()
        .findById(cobranca.pagamentoId)
        .lean();
      expect(pagamento).toMatchObject({ situacao: 'aprovado' });
      expect(pagamento?.aprovadoEm).toBeInstanceOf(Date);
      const consulta = simulado.recebidas.find(
        ({ caminho }) => caminho === PAGAMENTO_NO_PROVEDOR,
      );
      expect(consulta?.cabecalhos.authorization).toBe('Bearer APP_USR-ana');

      const lista = listaPedidosPainelSchema.parse(
        (
          await request(app.getHttpServer())
            .get('/api/painel/pedidos')
            .set('Authorization', `Bearer ${tokenAna}`)
            .expect(200)
        ).body,
      );
      expect(lista.pedidos).toEqual([
        expect.objectContaining({
          status: 'novo',
          pagamento: expect.objectContaining({
            forma: 'pix',
            pix: { provedor: 'mercado_pago', situacao: 'aprovado' },
          }) as unknown,
        }),
      ]);
    });

    it('E6-11 (a): com o PIX da plataforma desligado, pagar o PIX criado antes muda o pedido para Novo como antes', async () => {
      const cobranca = await semear(ana);
      await modelo<object>(MODELO_CONFIGURACOES_PLATAFORMA).updateOne(
        { chave: 'pix' },
        { $set: { ativo: false, provedor: 'mercado_pago' } },
        { upsert: true },
      );

      expect((await notificar()).status).toBe(200);
      await esperar(async () => (await pedidoDe(cobranca)).status === 'novo');

      expect((await pedidoDe(cobranca)).status).toBe('novo');
    });

    it('seção 5.4: o painel recebe pedido:recebido e o acompanhamento recebe pedido:atualizado com status novo e pix nulo, uma vez cada', async () => {
      const cobranca = await semear(ana);

      await executar();

      const recebidos = emitidos('pedido:recebido');
      const atualizados = emitidos('pedido:atualizado');
      expect(recebidos).toHaveLength(1);
      expect(recebidos[0][0]).toBe('/painel');
      expect(recebidos[0][1]).toBe(`loja:${ana}`);
      expect(cargaPedidoPainelSchema.parse(recebidos[0][3])).toMatchObject({
        pedido: {
          status: 'novo',
          pagamento: { pix: { situacao: 'aprovado' } },
        },
      });
      expect(atualizados).toHaveLength(1);
      expect(atualizados[0][0]).toBe('/acompanhamento');
      expect(atualizados[0][1]).toBe(`pedido:${cobranca.pedidoId}`);
      expect(cargaPedidoPublicoSchema.parse(atualizados[0][3])).toMatchObject({
        pedido: { status: 'novo', pix: null },
      });
    });
  });

  describe('RNF10 e RNF14: idempotência', () => {
    it('a mesma notificação processada 3 vezes em sequência: um registro novo no histórico e um pedido:recebido', async () => {
      const cobranca = await semear(ana);

      for (let i = 0; i < 3; i += 1) await executar();

      expect(await vezesNovo(cobranca)).toBe(1);
      expect(emitidos('pedido:recebido')).toHaveLength(1);
      expect(await situacaoDoPagamento(cobranca)).toBe('aprovado');
    });

    it('a mesma notificação processada 3 vezes ao mesmo tempo: um registro novo no histórico e um pedido:recebido', async () => {
      const cobranca = await semear(ana);

      await Promise.all([executar(), executar(), executar()]);

      expect(await vezesNovo(cobranca)).toBe(1);
      expect(emitidos('pedido:recebido')).toHaveLength(1);
      expect(await situacaoDoPagamento(cobranca)).toBe('aprovado');
    });

    it('a notificação de um pagamento da loja A nunca muda pedido da loja B', async () => {
      const deAna = await semear(ana, { idExterno: ID_EXTERNO });
      const deBeto = await semear(beto, { idExterno: '777' });

      await executar(ID_EXTERNO);

      expect((await pedidoDe(deAna)).status).toBe('novo');
      expect((await pedidoDe(deBeto)).status).toBe('aguardando_pagamento');
      expect(await situacaoDoPagamento(deBeto)).toBe('pendente');
      expect(emitidos('pedido:recebido').map((c) => c[1])).toEqual([
        `loja:${ana}`,
      ]);
      expect(
        simulado.recebidas.map(({ cabecalhos }) => cabecalhos.authorization),
      ).toEqual(['Bearer APP_USR-ana']);
    });

    it('confirmação e cancelamento pelo cliente no mesmo instante: o pedido continua cancelado e o pagamento continua pendente (a transação é desfeita)', async () => {
      const cobranca = await semear(ana, { status: 'cancelado' });
      const confirmar = app.get(ConfirmarPagamentoPix, { strict: false });
      const pagamento = (await repositorioPagamentos.buscarPorPedido(
        ana,
        cobranca.pedidoId,
      ))!;
      const pedido = (await repositorioPedidos.buscar(ana, cobranca.pedidoId))!;

      expect(await confirmar.executar(ana, pagamento, pedido)).toBe(false);

      expect((await pedidoDe(cobranca)).status).toBe('cancelado');
      expect(await situacaoDoPagamento(cobranca)).toBe('pendente');
      expect(emitidos('pedido:recebido')).toEqual([]);
    });
  });

  describe('tabela da seção 11.17', () => {
    it('valor diferente do cobrado: não confirma', async () => {
      const cobranca = await semear(ana);
      simulado.responder('GET', PAGAMENTO_NO_PROVEDOR, {
        status: 200,
        corpo: {
          status: 'processed',
          status_detail: 'accredited',
          total_amount: '34.99',
        },
      });

      expect(await executar()).toMatchObject({ tipo: 'valor_divergente' });

      expect((await pedidoDe(cobranca)).status).toBe('aguardando_pagamento');
      expect(await situacaoDoPagamento(cobranca)).toBe('pendente');
    });

    it('E3-7 b: pagamento expirado com o provedor aprovado em outro valor: estorno_pendente, um só job de estorno e o pedido continua cancelado', async () => {
      const cobranca = await semear(ana, {
        status: 'cancelado',
        situacao: 'expirado',
      });
      simulado.responder('GET', PAGAMENTO_NO_PROVEDOR, {
        status: 200,
        corpo: {
          status: 'processed',
          status_detail: 'accredited',
          total_amount: '34.99',
        },
      });

      expect(await executar()).toMatchObject({
        tipo: 'estorno_agendado',
        divergencia: { valorCobrado: 3500, valorRecebido: 3499 },
      });
      expect(await executar()).toEqual({ tipo: 'sem_efeito' });

      expect(await situacaoDoPagamento(cobranca)).toBe('estorno_pendente');
      expect((await pedidoDe(cobranca)).status).toBe('cancelado');
      expect(await filaEstornos.count()).toBe(1);
    });

    it.each(['expirado', 'cancelado'] as const)(
      'pagamento %s com o provedor aprovado: estorno_pendente, estorno agendado e o pedido continua cancelado (seção 5.4)',
      async (situacao) => {
        const cobranca = await semear(ana, { status: 'cancelado', situacao });

        expect(await executar()).toEqual({ tipo: 'estorno_agendado' });
        expect(await executar()).toEqual({ tipo: 'sem_efeito' });

        expect(await situacaoDoPagamento(cobranca)).toBe('estorno_pendente');
        expect((await pedidoDe(cobranca)).status).toBe('cancelado');
        const pagamento = await pagamentos()
          .findById(cobranca.pagamentoId)
          .lean();
        expect(pagamento?.estornoSolicitadoEm).toBeInstanceOf(Date);
        const job = await filaEstornos.getJob(
          `estornar-${cobranca.pagamentoId}`,
        );
        expect(job?.name).toBe('estornar-pagamento');
        expect(job?.data).toEqual({
          tenantId: ana,
          pagamentoId: cobranca.pagamentoId,
        });
        expect(await filaEstornos.count()).toBe(1);
      },
    );

    it('cobrança sem pedido: cobranca_sem_pedido, sem consultar o provedor', async () => {
      expect(await executar()).toEqual({ tipo: 'cobranca_sem_pedido' });
      expect(simulado.recebidas).toEqual([]);
    });

    it('provedor fora: o job falha, para ser repetido, e nada muda', async () => {
      const cobranca = await semear(ana);
      simulado.responder('GET', PAGAMENTO_NO_PROVEDOR, { status: 503 });

      await expect(executar()).rejects.toThrow(ProvedorIndisponivel);

      expect(await situacaoDoPagamento(cobranca)).toBe('pendente');
    });

    it.each([
      [
        'credenciais recusadas pelo provedor',
        () => {
          simulado.responder('GET', PAGAMENTO_NO_PROVEDOR, { status: 401 });
          return Promise.resolve();
        },
      ],
      [
        'loja sem conexão',
        async () => {
          await lojas.updateOne({ _id: ana }, { $set: { provedorPix: null } });
        },
      ],
    ])(
      'RNF13: %s: sem_credenciais, sem repetir e nada muda',
      async (_caso, preparar) => {
        const cobranca = await semear(ana);
        await preparar();

        expect(await executar()).toEqual({
          tipo: 'sem_credenciais',
          tenantId: ana,
          numeroPedido: (await pedidoDe(cobranca)).numero,
        });
        expect(await situacaoDoPagamento(cobranca)).toBe('pendente');
      },
    );
  });
});
