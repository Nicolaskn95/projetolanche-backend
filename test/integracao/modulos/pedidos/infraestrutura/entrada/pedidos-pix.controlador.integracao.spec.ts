import { randomUUID } from 'node:crypto';

import { getQueueToken } from '@nestjs/bullmq';
import { Logger, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  categoriaSchema,
  listaPedidosPainelSchema,
  pedidoPainelSchema,
  pedidoPublicoSchema,
  produtoSchema,
  type CriarPedidoEntrada,
  type PedidoPublico,
} from '../../../../../../src/contratos';
import {
  lerConfiguracao,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import {
  CIFRADOR,
  type Cifrador,
} from '../../../../../../src/compartilhado/criptografia/cifrador.porta';
import {
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
} from '../../../../../../src/compartilhado/filas/filas';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ExpirarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import { VarrerPagamentosPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pagamentos-pix.caso-de-uso';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import { MODELO_CLIENTES } from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { PROVEDOR_PIX } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import {
  REPOSITORIO_PAGAMENTOS,
  type RepositorioPagamentos,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import {
  MODELO_PAGAMENTOS,
  type DocumentoPagamento,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/pagamentos.esquema';
import { ProvedorPixMercadoPago } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/provedor-pix.mercado-pago';
import {
  NOTIFICADOR_PEDIDOS,
  type NotificadorPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/notificador-pedidos.porta';
import { MODELO_CONTADORES } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/contadores.esquema';
import { MODELO_PEDIDOS } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

/** Sábado, 14/11/2026, 19:30 em São Paulo; a loja abre no sábado das 18:00 às 23:00. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
/** Validade devolvida pelo provedor: 1 segundo antes dos 15 minutos pedidos. */
const VALIDADE_DO_PROVEDOR = '2026-11-14T22:44:59.000Z';
const TEMPO_LIMITE_TESTE_MS = 500;
const COBRANCA = '/v1/payments';
const SEM_DIA = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [],
};

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;
type Lojas = Model<{
  slug: string;
  provedorPix: Record<string, unknown> | null;
}>;

describe('pedido com PIX (aplicação inteira, MongoDB, Redis e Mercado Pago simulado; seção 11.16)', () => {
  let app: INestApplication<App>;
  let simulado: Simulado;
  let painel: ReturnType<typeof clientePainel>;
  let lojas: Lojas;
  let pagamentos: Model<DocumentoPagamento>;
  let fila: Queue;
  let cifrador: Cifrador;
  let aviso: jest.SpyInstance;
  let tokenAna: string;
  let burger: string;

  const modelo = <D>(nome: string) =>
    app.get<Model<D>>(getModelToken(nome), { strict: false });
  const contar = (nome: string) => modelo(nome).countDocuments();

  async function lojaAberta(prefixo: string): Promise<string> {
    const token = await painel.cadastrar(prefixo);
    const comToken = (caminho: string, corpo: object) =>
      request(app.getHttpServer())
        .put(caminho)
        .set('Authorization', `Bearer ${token}`)
        .send(corpo)
        .expect(200);
    await comToken('/api/painel/loja/dados', {
      nome: `Lanche ${prefixo}`,
      telefone: '13987654321',
      endereco: {
        cep: '11010000',
        logradouro: 'Rua do Comércio',
        numero: '1',
        complemento: null,
        bairro: 'Centro',
        cidade: 'Santos',
        uf: 'SP',
      },
    });
    await comToken('/api/painel/loja/horarios', {
      horarios: {
        ...SEM_DIA,
        sabado: [{ abertura: '18:00', fechamento: '23:00' }],
      },
    });
    return token;
  }

  /** Grava a conexão da loja como a fatia B22 grava, com os tokens cifrados e longe de vencer. */
  async function conectar(slug: string, idConta = '998877'): Promise<void> {
    await lojas.updateOne(
      { slug },
      {
        $set: {
          provedorPix: {
            provedor: 'mercado_pago',
            idConta,
            tokenAcessoCifrado: cifrador.cifrar('APP_USR-acesso'),
            tokenRenovacaoCifrado: cifrador.cifrar('TG-renovacao'),
            expiraEm: new Date('2027-05-20T00:00:00.000Z'),
            conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
            credenciaisRecusadasEm: null,
          },
        },
      },
    );
  }
  const conexaoDe = async (slug: string) =>
    (await lojas.findOne({ slug }).lean())?.provedorPix ?? null;

  /** Cada chave de idempotência é uma cobrança diferente no provedor, com outro `id`. */
  function cobrancaResponde(extra: object = {}, id = 1234567890): void {
    simulado.responder('POST', COBRANCA, {
      status: 201,
      corpo: {
        id,
        status: 'pending',
        date_of_expiration: '2026-11-14T19:44:59.000-03:00',
        point_of_interaction: {
          transaction_data: { qr_code: '00020126580014br.gov.bcb.pix0136' },
        },
      },
      ...extra,
    });
  }
  const cobrancasRecebidas = () =>
    simulado.recebidas.filter(({ caminho }) => caminho === COBRANCA);
  const chavesEnviadas = () =>
    cobrancasRecebidas().map(
      ({ cabecalhos }) => cabecalhos['x-idempotency-key'],
    );

  const entrada = (
    campos: Partial<CriarPedidoEntrada> = {},
  ): CriarPedidoEntrada => ({
    chaveIdempotencia: randomUUID(),
    cliente: { nome: 'Carla', whatsapp: '13999990000' },
    itens: [
      {
        produtoId: burger,
        quantidade: 2,
        observacao: null,
        opcoes: [],
        precoUnitarioEsperado: 2000,
      },
    ],
    entrega: { tipo: 'retirada' },
    pagamento: { forma: 'pix' },
    ...campos,
  });
  const enviar = (corpo: object, slug = 'lanche-pix-ana') =>
    request(app.getHttpServer())
      .post(`/api/publico/lojas/${slug}/pedidos`)
      .send(corpo);

  async function criado(corpo: object): Promise<PedidoPublico> {
    const resposta = await enviar(corpo);
    expect(resposta.status).toBe(201);
    return pedidoPublicoSchema.parse(resposta.body);
  }

  async function nadaGravado(): Promise<void> {
    expect(await contar(MODELO_PEDIDOS)).toBe(0);
    expect(await contar(MODELO_CLIENTES)).toBe(0);
    expect(await contar(MODELO_CONTADORES)).toBe(0);
    expect(await contar(MODELO_PAGAMENTOS)).toBe(0);
    expect(
      (await conexaoDe('lanche-pix-ana'))?.pedidosGravados,
    ).toBeUndefined();
    expect(await fila.count()).toBe(0);
    expect(aviso).not.toHaveBeenCalled();
  }

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
    const relogio = new RelogioFixo(SABADO_19H30);
    const base = lerConfiguracao(process.env);
    const configuracao: Configuracao = {
      ...base,
      mercadoPago: { ...base.mercadoPago, urlApi: simulado.url },
    };
    app = await subirAplicacao(configuracao, relogio, [
      [
        PROVEDOR_PIX,
        new ProvedorPixMercadoPago(
          configuracao.mercadoPago,
          configuracao.urlApiPublica,
          relogio,
          TEMPO_LIMITE_TESTE_MS,
        ),
      ],
    ]);
    painel = clientePainel(app);
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_PRODUTOS,
      MODELO_PEDIDOS,
      MODELO_CLIENTES,
      MODELO_CONTADORES,
      MODELO_PAGAMENTOS,
    );
    lojas = modelo(MODELO_LOJAS);
    pagamentos = modelo(MODELO_PAGAMENTOS);
    fila = app.get(getQueueToken(FILA_EXPIRACAO_PIX), { strict: false });
    cifrador = app.get(CIFRADOR, { strict: false });
    tokenAna = await lojaAberta('pix-ana');
    await lojaAberta('pix-beto');
    const categoria = categoriaSchema.parse(
      (
        await painel.chamar('post', '/categorias', tokenAna, {
          nome: 'Lanches',
        })
      ).body,
    );
    burger = produtoSchema.parse(
      (
        await painel.chamar('post', '/produtos', tokenAna, {
          categoriaId: categoria.id,
          nome: 'X-Burger',
          descricao: 'Pão e carne',
          preco: 2000,
          gruposOpcoesIds: [],
        })
      ).body,
    ).id;
    aviso = jest.spyOn(
      app.get<NotificadorPedidos>(NOTIFICADOR_PEDIDOS, { strict: false }),
      'pedidoRecebido',
    );
  });

  beforeEach(async () => {
    for (const nome of [MODELO_PEDIDOS, MODELO_CLIENTES, MODELO_CONTADORES]) {
      await modelo(nome).deleteMany({});
    }
    await pagamentos.deleteMany({});
    await fila.obliterate({ force: true });
    await conectar('lanche-pix-ana');
    simulado.limpar();
    cobrancaResponde();
    aviso.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    aviso = jest.spyOn(
      app.get<NotificadorPedidos>(NOTIFICADOR_PEDIDOS, { strict: false }),
      'pedidoRecebido',
    );
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await app.close();
    await simulado.fechar();
  });

  describe('201', () => {
    it('RF06: aguardando pagamento, com o Copia e Cola e a validade do provedor; o pagamento pendente com o total', async () => {
      const pedido = await criado(entrada());

      expect(pedido).toMatchObject({
        status: 'aguardando_pagamento',
        total: 4000,
        podeCancelar: true,
        pix: {
          copiaECola: '00020126580014br.gov.bcb.pix0136',
          expiraEm: VALIDADE_DO_PROVEDOR,
        },
      });
      const [pagamento] = await pagamentos.find({}).lean();
      expect(pagamento).toMatchObject({
        provedor: 'mercado_pago',
        idExterno: '1234567890',
        idConta: '998877',
        valor: 4000,
        situacao: 'pendente',
        expiraEm: new Date(VALIDADE_DO_PROVEDOR),
      });
      expect(cobrancasRecebidas()[0].corpo).toMatchObject({
        transaction_amount: 40,
        description: 'Pedido na Lanche pix-ana',
      });
    });

    it('RF06, RF17: o acompanhamento devolve o mesmo PIX', async () => {
      const { tokenAcompanhamento, pix } = await criado(entrada());

      const resposta = await request(app.getHttpServer())
        .get(`/api/publico/lojas/lanche-pix-ana/pedidos/${tokenAcompanhamento}`)
        .expect(200);

      expect(pedidoPublicoSchema.parse(resposta.body).pix).toEqual(pix);
    });

    it('RF10: não avisa o painel e o pedido não aparece na lista do Kanban', async () => {
      await criado(entrada());

      const resposta = await request(app.getHttpServer())
        .get('/api/painel/pedidos')
        .set('Authorization', `Bearer ${tokenAna}`)
        .expect(200);

      expect(listaPedidosPainelSchema.parse(resposta.body).pedidos).toEqual([]);
      expect(aviso).not.toHaveBeenCalled();
    });

    it('seção 5.4: agenda a expiração com atraso até a validade e o jobId expirar-<pagamentoId>', async () => {
      await criado(entrada());
      const [pagamento] = await pagamentos.find({}).lean();

      const job = await fila.getJob(`expirar-${pagamento._id.toHexString()}`);

      expect(job).toMatchObject({
        name: 'expirar-pagamento',
        data: { pagamentoId: pagamento._id.toHexString() },
        opts: expect.objectContaining({
          delay: 14 * 60_000 + 59_000,
        }) as unknown,
      });
    });

    it('seção 11.15: cada pedido PIX com a mesma conta soma 1 em pedidosGravados; Dinheiro e Cartão não mexem na loja', async () => {
      await criado(entrada());
      cobrancaResponde({}, 1234567891);
      await criado(entrada());
      await criado(
        entrada({ pagamento: { forma: 'dinheiro', trocoPara: null } }),
      );
      await criado(entrada({ pagamento: { forma: 'cartao_entrega' } }));

      expect((await conexaoDe('lanche-pix-ana'))?.pedidosGravados).toBe(2);
    });

    it('E3-3: Dinheiro e Cartão na Entrega continuam aceitos em loja conectada e desconectada, com pix null', async () => {
      const dinheiro = entrada({
        pagamento: { forma: 'dinheiro', trocoPara: 5000 },
      });
      expect((await criado(dinheiro)).pix).toBeNull();
      await lojas.updateOne(
        { slug: 'lanche-pix-ana' },
        { $set: { provedorPix: null } },
      );

      const cartao = await criado(
        entrada({ pagamento: { forma: 'cartao_entrega' } }),
      );

      expect(cartao).toMatchObject({ status: 'novo', pix: null });
      expect(cobrancasRecebidas()).toEqual([]);
    });

    it('seção 11.16: no painel, pagamento.pix traz o provedor e a situação, sem troco; nas outras formas, null', async () => {
      const pix = await criado(entrada());
      await criado(entrada({ pagamento: { forma: 'cartao_entrega' } }));
      // O pagamento confirmado (fatia B24) leva o pedido a `novo` e o pagamento a `aprovado`.
      await modelo(MODELO_PEDIDOS).updateOne(
        { tokenAcompanhamento: pix.tokenAcompanhamento },
        { $set: { status: 'novo' } },
      );
      await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });

      const resposta = await request(app.getHttpServer())
        .get('/api/painel/pedidos')
        .set('Authorization', `Bearer ${tokenAna}`)
        .expect(200);

      expect(
        listaPedidosPainelSchema
          .parse(resposta.body)
          .pedidos.map(({ pagamento }) => pagamento),
      ).toEqual([
        {
          forma: 'pix',
          trocoPara: null,
          troco: null,
          pix: { provedor: 'mercado_pago', situacao: 'aprovado' },
        },
        { forma: 'cartao_entrega', trocoPara: null, troco: null, pix: null },
      ]);
    });
  });

  describe('RNF10: idempotência', () => {
    it('a mesma chave duas vezes devolve o mesmo pedido com uma única cobrança', async () => {
      const corpo = entrada();
      const primeiro = await criado(corpo);

      expect(await criado(corpo)).toEqual(primeiro);
      expect(cobrancasRecebidas()).toHaveLength(1);
      expect(await contar(MODELO_PAGAMENTOS)).toBe(1);
    });

    it('depois de PROVEDOR_PIX_INDISPONIVEL, repetir o mesmo carrinho envia a mesma chave <chave>-<total>; outro total, outra', async () => {
      const corpo = entrada();
      cobrancaResponde({ status: 503 });
      erroDa(await enviar(corpo), 503, 'PROVEDOR_PIX_INDISPONIVEL');
      erroDa(await enviar(corpo), 503, 'PROVEDOR_PIX_INDISPONIVEL');
      cobrancaResponde();
      await criado({ ...corpo, itens: [{ ...corpo.itens[0], quantidade: 3 }] });

      expect(chavesEnviadas()).toEqual([
        `${corpo.chaveIdempotencia}-4000`,
        `${corpo.chaveIdempotencia}-4000`,
        `${corpo.chaveIdempotencia}-6000`,
      ]);
    });
  });

  describe('erros: nenhum pedido, cliente, contador nem pagamento gravado', () => {
    it('RF06, RF29: loja desconectada responde PIX_INDISPONIVEL no campo pagamento.forma, sem chamar o provedor', async () => {
      await lojas.updateOne(
        { slug: 'lanche-pix-ana' },
        { $set: { provedorPix: null } },
      );

      const erro = erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');

      expect(erro.detalhes.map(({ campo }) => campo)).toEqual([
        'pagamento.forma',
      ]);
      expect(cobrancasRecebidas()).toEqual([]);
      await nadaGravado();
    });

    it('RF29: loja em reconectar responde PIX_INDISPONIVEL', async () => {
      await lojas.updateOne(
        { slug: 'lanche-pix-ana' },
        { $set: { 'provedorPix.credenciaisRecusadasEm': SABADO_19H30 } },
      );

      erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');
      await nadaGravado();
    });

    it('RF29: credenciais recusadas na cobrança gravam credenciaisRecusadasEm e respondem PIX_INDISPONIVEL', async () => {
      cobrancaResponde({ status: 401 });

      erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');

      expect(
        (await conexaoDe('lanche-pix-ana'))?.credenciaisRecusadasEm,
      ).toEqual(SABADO_19H30);
      await nadaGravado();
    });

    it.each([
      ['fora (5xx)', { status: 500 }],
      ['lento (tempo limite)', { esperaMs: TEMPO_LIMITE_TESTE_MS + 300 }],
    ])('provedor %s: PROVEDOR_PIX_INDISPONIVEL', async (_caso, resposta) => {
      cobrancaResponde(resposta);

      const erro = erroDa(
        await enviar(entrada()),
        503,
        'PROVEDOR_PIX_INDISPONIVEL',
      );

      expect(erro.mensagem).toBe(
        'Não foi possível gerar o PIX agora. Tente de novo ou escolha outra forma de pagamento.',
      );
      await nadaGravado();
    });

    it('seção 11.15: a loja desconecta enquanto o provedor cria a cobrança: PIX_INDISPONIVEL e nada agendado', async () => {
      cobrancaResponde({
        antes: async () => {
          await lojas.updateOne(
            { slug: 'lanche-pix-ana' },
            { $set: { provedorPix: null } },
          );
        },
      });

      erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');

      expect(cobrancasRecebidas()).toHaveLength(1);
      await nadaGravado();
    });

    it('seção 11.15: a loja troca de conta enquanto o provedor cria a cobrança: PIX_INDISPONIVEL e nada agendado', async () => {
      cobrancaResponde({ antes: () => conectar('lanche-pix-ana', '112233') });

      erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');

      expect(await contar(MODELO_PEDIDOS)).toBe(0);
      expect(await contar(MODELO_PAGAMENTOS)).toBe(0);
      expect(await contar(MODELO_CONTADORES)).toBe(0);
      expect(await fila.count()).toBe(0);
    });

    it('RNF02: a cobrança é criada antes da transação; a transação que falha não grava nada nem consome o número', async () => {
      const repositorio = app.get<RepositorioPagamentos>(
        REPOSITORIO_PAGAMENTOS,
        { strict: false },
      );
      jest
        .spyOn(repositorio, 'inserir')
        .mockRejectedValueOnce(new Error('banco fora'));

      expect((await enviar(entrada())).status).toBe(500);

      expect(cobrancasRecebidas()).toHaveLength(1);
      await nadaGravado();
      expect((await criado(entrada())).numero).toBe(1);
    });
  });

  describe('RNF02: fila fora', () => {
    it('a falha ao agendar não desfaz o pedido e vai para o log com a loja e o número', async () => {
      jest.spyOn(fila, 'add').mockRejectedValueOnce(new Error('Redis fora'));
      const log = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      const pedido = await criado(entrada());

      expect(pedido.status).toBe('aguardando_pagamento');
      expect(await contar(MODELO_PAGAMENTOS)).toBe(1);
      const loja = await lojas.findOne({ slug: 'lanche-pix-ana' }).orFail();
      expect(log).toHaveBeenCalledWith(
        expect.stringContaining(
          `pedido ${pedido.numero} da loja ${loja._id.toHexString()}: Redis fora`,
        ),
      );
    });
  });

  it('RNF14: o pedido PIX de outra loja não é achado pelo token na loja errada', async () => {
    const { tokenAcompanhamento } = await criado(entrada());

    await request(app.getHttpServer())
      .get(`/api/publico/lojas/lanche-pix-beto/pedidos/${tokenAcompanhamento}`)
      .expect(404);
  });
  describe('seção 11.18 e RF19: expiração, varredura e cancelamento antes do pagamento', () => {
    const NO_PROVEDOR = '/v1/payments/1234567890';
    const caminhoPedido = (token: string) =>
      `/api/publico/lojas/lanche-pix-ana/pedidos/${token}`;
    const pedidoGravado = () =>
      modelo<object>(MODELO_PEDIDOS).findOne({}).lean();
    const statusGravado = async () =>
      (await modelo<{ status: string }>(MODELO_PEDIDOS).findOne({}).lean())
        ?.status;

    it('RF19: o cliente cancela e o pedido e o pagamento ficam cancelados, sem Copia e Cola', async () => {
      const { tokenAcompanhamento } = await criado(entrada());

      const resposta = await request(app.getHttpServer())
        .post(`${caminhoPedido(tokenAcompanhamento)}/cancelamento`)
        .expect(200);

      expect(pedidoPublicoSchema.parse(resposta.body)).toMatchObject({
        status: 'cancelado',
        pix: null,
      });
      expect(await statusGravado()).toBe('cancelado');
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('cancelado');
    });

    it('RF19: pagamento aprovado no mesmo instante: TRANSICAO_STATUS_INVALIDA e a transação desfaz o cancelamento do pedido', async () => {
      const { tokenAcompanhamento } = await criado(entrada());
      await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });

      const resposta = await request(app.getHttpServer())
        .post(`${caminhoPedido(tokenAcompanhamento)}/cancelamento`)
        .expect(422);

      expect((resposta.body as { codigo: string }).codigo).toBe(
        'TRANSICAO_STATUS_INVALIDA',
      );
      expect(await statusGravado()).toBe('aguardando_pagamento');
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('aprovado');
    });

    it('seção 5.4: o job expira o pagamento e cancela o pedido com o motivo, na mesma transação', async () => {
      await criado(entrada());
      const pagamento = (await pagamentos.findOne({}).lean())!;
      simulado.responder('GET', NO_PROVEDOR, {
        status: 200,
        corpo: { status: 'pending', transaction_amount: 40 },
      });

      const resultado = await app
        .get(ExpirarPagamentoPix, { strict: false })
        .executar(
          tenantIdDe(pagamento.tenantId.toHexString()),
          pagamento._id.toHexString(),
        );

      expect(resultado.tipo).toBe('expirado');
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('expirado');
      expect(await pedidoGravado()).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'O pagamento PIX não foi confirmado em 15 minutos.',
      });
    });

    it('seção 11.18: a varredura cria um job de expiração para o vencido sem job, e rodar duas vezes não repete', async () => {
      await criado(entrada());
      await fila.obliterate({ force: true });
      await pagamentos.updateOne(
        {},
        { $set: { expiraEm: new Date('2026-11-14T22:00:00.000Z') } },
      );
      const varrer = app.get(VarrerPagamentosPix, { strict: false });

      await varrer.executar();
      await varrer.executar();

      const jobs = await fila.getJobs(['delayed', 'waiting', 'active']);
      expect(jobs.map((job) => job.name)).toEqual(['expirar-pagamento']);
    });
  });

  describe('seção 11.19 e RF26: estorno do pedido PIX pago', () => {
    const NO_PROVEDOR = '/v1/payments/1234567890';
    const ESTORNO = `${NO_PROVEDOR}/refunds`;
    const pagamentoGravado = () => pagamentos.findOne({}).lean();
    const estornosRecebidos = () =>
      simulado.recebidas.filter(({ caminho }) => caminho === ESTORNO);
    const aguardar = async (condicao: () => Promise<boolean>) => {
      for (let i = 0; i < 100 && !(await condicao()); i += 1) {
        await new Promise((resolver) => setTimeout(resolver, 50));
      }
    };

    /** Põe o único pedido da loja no status e devolve o id dele. */
    async function pedidoId(status: string): Promise<string> {
      const pedido = await modelo<{ _id: { toHexString(): string } }>(
        MODELO_PEDIDOS,
      ).findOneAndUpdate({}, { $set: { status } });
      return pedido!._id.toHexString();
    }

    /** O pedido PIX já pago: o que a confirmação do webhook (B24) deixa gravado. */
    async function pago(status = 'novo'): Promise<string> {
      await criado(entrada());
      await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });
      return pedidoId(status);
    }
    const encerrar = (acao: 'recusa' | 'cancelamento', id: string) =>
      request(app.getHttpServer())
        .post(`/api/painel/pedidos/${id}/${acao}`)
        .set('Authorization', `Bearer ${tokenAna}`)
        .send({ motivo: 'Acabou o pão.' });

    it.each([
      ['recusar um novo', 'recusa', 'novo', 'recusado'],
      ['cancelar um confirmado', 'cancelamento', 'confirmado', 'cancelado'],
    ] as const)(
      'RF26: %s pago: responde estorno_pendente e o job estorna com a chave estorno-<id> e passa a estornado',
      async (_caso, acao, status, destino) => {
        const id = await pago(status);
        simulado.responder('POST', ESTORNO, { status: 201, corpo: {} });

        const resposta = await encerrar(acao, id);

        expect(resposta.status).toBe(200);
        expect(pedidoPainelSchema.parse(resposta.body)).toMatchObject({
          status: destino,
          pagamento: { pix: { situacao: 'estorno_pendente' } },
        });
        await aguardar(
          async () => (await pagamentoGravado())?.situacao === 'estornado',
        );
        const pagamento = (await pagamentoGravado())!;
        expect(pagamento.situacao).toBe('estornado');
        expect(pagamento.estornoSolicitadoEm).toBeInstanceOf(Date);
        expect(pagamento.estornadoEm).toBeInstanceOf(Date);
        expect(estornosRecebidos()).toHaveLength(1);
        expect(estornosRecebidos()[0].cabecalhos['x-idempotency-key']).toBe(
          `estorno-${pagamento._id.toHexString()}`,
        );
      },
    );

    it('seção 5.4: o cliente cancela o novo pago e o estorno é feito do mesmo jeito', async () => {
      const { tokenAcompanhamento } = await criado(entrada());
      await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });
      await modelo(MODELO_PEDIDOS).updateOne({}, { $set: { status: 'novo' } });
      simulado.responder('POST', ESTORNO, { status: 201, corpo: {} });

      await request(app.getHttpServer())
        .post(
          `/api/publico/lojas/lanche-pix-ana/pedidos/${tokenAcompanhamento}/cancelamento`,
        )
        .expect(200);

      await aguardar(
        async () => (await pagamentoGravado())?.situacao === 'estornado',
      );
      expect((await pagamentoGravado())?.situacao).toBe('estornado');
      expect(estornosRecebidos()).toHaveLength(1);
    });

    it('RF26: o pagamento mudou antes da gravação: 422, pedido intacto e nenhum estorno', async () => {
      const id = await pago();
      await pagamentos.updateOne({}, { $set: { situacao: 'estornado' } });

      const resposta = await encerrar('recusa', id);

      expect(resposta.status).toBe(422);
      expect(
        (await modelo<{ status: string }>(MODELO_PEDIDOS).findOne({}).lean())
          ?.status,
      ).toBe('novo');
      expect(estornosRecebidos()).toEqual([]);
    });

    it('RNF02: o provedor fora na última tentativa deixa estorno_falhou com estornoFalhouEm', async () => {
      await pago();
      const pagamento = (await pagamentoGravado())!;
      await pagamentos.updateOne(
        {},
        { $set: { situacao: 'estorno_pendente' } },
      );
      simulado.responder('POST', ESTORNO, { status: 500, corpo: {} });
      const filaEstornos = app.get<Queue>(getQueueToken(FILA_ESTORNOS_PIX), {
        strict: false,
      });

      await filaEstornos.add(
        'estornar-pagamento',
        {
          tenantId: pagamento.tenantId.toHexString(),
          pagamentoId: pagamento._id.toHexString(),
        },
        { attempts: 1 },
      );

      await aguardar(
        async () => (await pagamentoGravado())?.situacao === 'estorno_falhou',
      );
      expect((await pagamentoGravado())?.situacao).toBe('estorno_falhou');
      expect((await pagamentoGravado())?.estornoFalhouEm).toBeInstanceOf(Date);
      await filaEstornos.obliterate({ force: true });
    });

    it('credenciais recusadas pelo provedor: estorno_falhou direto, sem nova tentativa', async () => {
      const id = await pago();
      simulado.responder('POST', ESTORNO, { status: 401, corpo: {} });

      await encerrar('recusa', id);

      await aguardar(
        async () => (await pagamentoGravado())?.situacao === 'estorno_falhou',
      );
      expect((await pagamentoGravado())?.situacao).toBe('estorno_falhou');
      expect(estornosRecebidos()).toHaveLength(1);
    });

    it('RF26: pedido com Dinheiro não pede estorno', async () => {
      await criado(
        entrada({ pagamento: { forma: 'dinheiro', trocoPara: null } }),
      );
      const id = await pedidoId('novo');

      expect((await encerrar('recusa', id)).status).toBe(200);

      expect(estornosRecebidos()).toEqual([]);
    });
  });
});
