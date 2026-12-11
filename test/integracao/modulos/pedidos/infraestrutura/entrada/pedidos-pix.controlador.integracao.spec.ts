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
  cardapioPublicoSchema,
  conexaoProvedorPixSchema,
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
import { MODELO_CONFIGURACOES_PLATAFORMA } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/configuracoes-plataforma.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import {
  CONEXAO_PIX_LOJA,
  type ConexaoPixLoja,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/conexao-pix-loja.porta';
import { CATALOGO_PROVEDORES_PIX } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/catalogo-provedores-pix.porta';
import { CatalogoProvedoresPixFixo } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/catalogo-provedores-pix.fixo';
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
/** Validade do pedido: 30 minutos depois da criação (o provedor recebe 1 minuto a mais). */
const VALIDADE_DO_PEDIDO = '2026-11-14T23:00:00.000Z';
const TEMPO_LIMITE_TESTE_MS = 500;
const COBRANCA = '/v1/orders';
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
  let tokenBeto: string;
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
        id: String(id),
        status: 'action_required',
        transactions: {
          payments: [
            {
              id: 'PAY1',
              payment_method: { qr_code: '00020126580014br.gov.bcb.pix0136' },
            },
          ],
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

  const configuracoesDaPlataforma = () =>
    modelo<object>(MODELO_CONFIGURACOES_PLATAFORMA);
  const gravarPixDaPlataforma = (ativo: boolean) =>
    configuracoesDaPlataforma().updateOne(
      { chave: 'pix' },
      { $set: { ativo, provedor: 'mercado_pago', atualizadoEm: new Date() } },
      { upsert: true },
    );
  const desligarPixDaPlataforma = () => gravarPixDaPlataforma(false);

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
        CATALOGO_PROVEDORES_PIX,
        new CatalogoProvedoresPixFixo([
          new ProvedorPixMercadoPago(
            configuracao.mercadoPago,
            relogio,
            TEMPO_LIMITE_TESTE_MS,
          ),
        ]),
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
    tokenBeto = await lojaAberta('pix-beto');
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
    await configuracoesDaPlataforma().deleteMany({});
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
    await configuracoesDaPlataforma().deleteMany({});
    await fila.obliterate({ force: true });
    await app.close();
    await simulado.fechar();
  });

  describe('201', () => {
    it('RF06: aguardando pagamento, com o Copia e Cola e a validade do pedido; o pagamento pendente com o total', async () => {
      const pedido = await criado(entrada());

      expect(pedido).toMatchObject({
        status: 'aguardando_pagamento',
        total: 4000,
        podeCancelar: true,
        pix: {
          copiaECola: '00020126580014br.gov.bcb.pix0136',
          expiraEm: VALIDADE_DO_PEDIDO,
        },
      });
      const [pagamento] = await pagamentos.find({}).lean();
      expect(pagamento).toMatchObject({
        provedor: 'mercado_pago',
        idExterno: '1234567890',
        idConta: '998877',
        valor: 4000,
        situacao: 'pendente',
        expiraEm: new Date(VALIDADE_DO_PEDIDO),
      });
      expect(cobrancasRecebidas()[0].corpo).toMatchObject({
        total_amount: '40.00',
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
          delay: 30 * 60_000,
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

  describe('E6-11 (a): PIX desligado pelo Super Admin', () => {
    const pixNoCardapio = async () =>
      cardapioPublicoSchema.parse(
        (
          await request(app.getHttpServer())
            .get('/api/publico/lojas/lanche-pix-ana/cardapio')
            .expect(200)
        ).body,
      ).loja.pixDisponivel;

    it('a loja conectada responde PIX_INDISPONIVEL sem chamar o provedor nem gravar; a conexão fica; Dinheiro segue aceito; religar volta sem nova conexão', async () => {
      const conexao = await conexaoDe('lanche-pix-ana');
      expect(await pixNoCardapio()).toBe(true);
      await desligarPixDaPlataforma();

      expect(await pixNoCardapio()).toBe(false);
      erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');
      expect(cobrancasRecebidas()).toEqual([]);
      await nadaGravado();
      expect(await conexaoDe('lanche-pix-ana')).toEqual(conexao);
      const dinheiro = await criado(
        entrada({ pagamento: { forma: 'dinheiro', trocoPara: null } }),
      );
      expect(dinheiro.status).toBe('novo');

      await gravarPixDaPlataforma(true);

      expect(await pixNoCardapio()).toBe(true);
      expect((await criado(entrada())).status).toBe('aguardando_pagamento');
    });

    it('o pedido PIX repetido com a mesma chave devolve o pedido criado antes, mesmo desligado', async () => {
      const corpo = entrada();
      const primeiro = await criado(corpo);
      await desligarPixDaPlataforma();

      expect(await criado(corpo)).toEqual(primeiro);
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
        expect.objectContaining({
          mensagem: 'Falha ao agendar a expiração do PIX.',
          tenantId: loja._id.toHexString(),
          numeroPedido: pedido.numero,
        }) as unknown,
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
    const NO_PROVEDOR = '/v1/orders/1234567890';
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
        corpo: { status: 'action_required', total_amount: '40.00' },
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
        motivoCancelamento: 'O pagamento PIX não foi confirmado em 30 minutos.',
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
    const NO_PROVEDOR = '/v1/orders/1234567890';
    const ESTORNO = `${NO_PROVEDOR}/refund`;
    beforeEach(() =>
      simulado.responder('GET', NO_PROVEDOR, {
        status: 200,
        corpo: { transactions: { payments: [{ id: 'PAY1' }] } },
      }),
    );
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

    const statusDoPedido = async () =>
      (await modelo<{ status: string }>(MODELO_PEDIDOS).findOne({}).lean())
        ?.status;
    const aprovadoComOutroValor = () =>
      simulado.responder('GET', NO_PROVEDOR, {
        status: 200,
        corpo: {
          status: 'processed',
          status_detail: 'accredited',
          total_amount: '39.99',
          transactions: { payments: [{ id: 'PAY1' }] },
        },
      });

    it('E3-7 b, RF26: o PIX aprovado com outro valor visto na expiração: pedido cancelado, reconsulta e estorno inteiro, só com a transação da order, pagamento estornado', async () => {
      await criado(entrada());
      const pagamento = (await pagamentos.findOne({}).lean())!;
      aprovadoComOutroValor();
      simulado.responder('POST', ESTORNO, { status: 201, corpo: {} });

      const resultado = await app
        .get(ExpirarPagamentoPix, { strict: false })
        .executar(
          tenantIdDe(pagamento.tenantId.toHexString()),
          pagamento._id.toHexString(),
        );

      expect(resultado.tipo).toBe('expirado');
      await aguardar(
        async () => (await pagamentoGravado())?.situacao === 'estornado',
      );
      expect((await pagamentoGravado())?.situacao).toBe('estornado');
      expect(await statusDoPedido()).toBe('cancelado');
      expect(estornosRecebidos()).toHaveLength(1);
      expect(estornosRecebidos()[0].corpo).toEqual({
        transactions: [{ id: 'PAY1' }],
      });
    });

    it('E3-7 b: o cliente cancela aguardando o PIX e o provedor tinha aprovado outro valor: a reconsulta leva ao estorno', async () => {
      const { tokenAcompanhamento } = await criado(entrada());
      aprovadoComOutroValor();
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
      expect(await statusDoPedido()).toBe('cancelado');
      expect(estornosRecebidos()).toHaveLength(1);
    });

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

    it('E6-11 (a): com o PIX da plataforma desligado, recusar o pedido PIX pago pede o estorno como antes', async () => {
      const id = await pago();
      await desligarPixDaPlataforma();
      simulado.responder('POST', ESTORNO, { status: 201, corpo: {} });

      expect((await encerrar('recusa', id)).status).toBe(200);

      await aguardar(
        async () => (await pagamentoGravado())?.situacao === 'estornado',
      );
      expect((await pagamentoGravado())?.situacao).toBe('estornado');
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

  describe('seção 11.15 e RF29, E3-6 (b): desconexão do provedor PIX', () => {
    const desconectar = (token = tokenAna) =>
      request(app.getHttpServer())
        .delete('/api/painel/provedor-pix/conexao')
        .set('Authorization', `Bearer ${token}`);
    const situacaoNoPainel = async (token = tokenAna) =>
      conexaoProvedorPixSchema.parse(
        (
          await request(app.getHttpServer())
            .get('/api/painel/provedor-pix')
            .set('Authorization', `Bearer ${token}`)
            .expect(200)
        ).body,
      ).situacao;
    const pixNoCardapio = async () =>
      cardapioPublicoSchema.parse(
        (
          await request(app.getHttpServer())
            .get('/api/publico/lojas/lanche-pix-ana/cardapio')
            .expect(200)
        ).body,
      ).loja.pixDisponivel;
    const aguardar = async (condicao: () => Promise<boolean>) => {
      for (let i = 0; i < 100 && !(await condicao()); i += 1) {
        await new Promise((resolver) => setTimeout(resolver, 50));
      }
    };

    it('E3-6 (b): pedido aguardando pagamento: 409 e a conexão não muda; expirado, responde 204', async () => {
      await criado(entrada());
      const antes = await conexaoDe('lanche-pix-ana');

      erroDa(await desconectar(), 409, 'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO');
      expect(await conexaoDe('lanche-pix-ana')).toEqual(antes);

      await pagamentos.updateOne({}, { $set: { situacao: 'expirado' } });
      expect((await desconectar()).status).toBe(204);
    });

    it('RF29: sem pagamento pendente: 204, nenhum token sobra, o painel vê desconectado, o cardápio sem PIX e o pedido PIX é recusado', async () => {
      expect(await pixNoCardapio()).toBe(true);

      const resposta = await desconectar();

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(await conexaoDe('lanche-pix-ana')).toBeNull();
      expect(await situacaoNoPainel()).toBe('desconectado');
      expect(await pixNoCardapio()).toBe(false);
      erroDa(await enviar(entrada()), 409, 'PIX_INDISPONIVEL');
      expect(cobrancasRecebidas()).toEqual([]);
    });

    it('loja já desconectada: 204 sem mudança; reconectar também desconecta', async () => {
      await lojas.updateOne(
        { slug: 'lanche-pix-ana' },
        { $set: { 'provedorPix.credenciaisRecusadasEm': new Date() } },
      );
      expect(await situacaoNoPainel()).toBe('reconectar');

      expect((await desconectar()).status).toBe(204);
      expect((await desconectar()).status).toBe(204);

      expect(await situacaoNoPainel()).toBe('desconectado');
    });

    it('RNF14: pendente de outra loja não impede, e desconectar uma loja não muda a outra', async () => {
      await conectar('lanche-pix-beto');
      await criado(entrada());

      expect((await desconectar(tokenBeto)).status).toBe(204);

      expect(await conexaoDe('lanche-pix-beto')).toBeNull();
      expect(await conexaoDe('lanche-pix-ana')).not.toBeNull();
      erroDa(await desconectar(), 409, 'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO');
    });

    it('E3-6 (b): depois da desconexão, recusar o pedido pago deixa estorno_falhou, sem chamar o provedor, com log de erro e aviso do pedido', async () => {
      await criado(entrada());
      await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });
      const pedido = await modelo<{ _id: { toHexString(): string } }>(
        MODELO_PEDIDOS,
      ).findOneAndUpdate({}, { $set: { status: 'novo' } });
      expect((await desconectar()).status).toBe(204);
      const log = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      const atualizado = jest.spyOn(
        app.get<NotificadorPedidos>(NOTIFICADOR_PEDIDOS, { strict: false }),
        'pedidoAtualizado',
      );

      const resposta = await request(app.getHttpServer())
        .post(`/api/painel/pedidos/${pedido!._id.toHexString()}/recusa`)
        .set('Authorization', `Bearer ${tokenAna}`)
        .send({ motivo: 'Acabou o pão.' });

      expect(resposta.status).toBe(200);
      await aguardar(
        async () =>
          (await pagamentos.findOne({}).lean())?.situacao === 'estorno_falhou',
      );
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe(
        'estorno_falhou',
      );
      expect(
        simulado.recebidas.filter(({ caminho }) => caminho.includes('/refund')),
      ).toEqual([]);
      // O consumidor grava `estorno_falhou` e só depois registra o log e avisa o pedido.
      await aguardar(() => Promise.resolve(log.mock.calls.length > 0));
      expect(log).toHaveBeenCalled();
      expect(atualizado).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({ situacao: 'estorno_falhou' }),
      );
    });

    it('seção 11.15, item 5: reconectada com outra conta, o estorno cai em estorno_falhou; com a mesma conta, é feito', async () => {
      const NO_REEMBOLSO = '/v1/orders/1234567890/refund';
      simulado.responder('GET', '/v1/orders/1234567890', {
        status: 200,
        corpo: { transactions: { payments: [{ id: 'PAY1' }] } },
      });
      simulado.responder('POST', NO_REEMBOLSO, { status: 201, corpo: {} });
      for (const [idConta, esperado] of [
        ['112233', 'estorno_falhou'],
        ['998877', 'estornado'],
      ] as const) {
        await pagamentos.deleteMany({});
        await modelo(MODELO_PEDIDOS).deleteMany({});
        await conectar('lanche-pix-ana');
        await criado(entrada());
        await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });
        const pedido = await modelo<{ _id: { toHexString(): string } }>(
          MODELO_PEDIDOS,
        ).findOneAndUpdate({}, { $set: { status: 'novo' } });
        await conectar('lanche-pix-ana', idConta);

        await request(app.getHttpServer())
          .post(`/api/painel/pedidos/${pedido!._id.toHexString()}/recusa`)
          .set('Authorization', `Bearer ${tokenAna}`)
          .send({ motivo: 'Acabou o pão.' })
          .expect(200);

        await aguardar(
          async () =>
            (await pagamentos.findOne({}).lean())?.situacao === esperado,
        );
        expect((await pagamentos.findOne({}).lean())?.situacao).toBe(esperado);
      }
      expect(
        simulado.recebidas.filter(({ caminho }) => caminho === NO_REEMBOLSO),
      ).toHaveLength(1);
    });

    describe('corrida com a criação do pedido PIX (seção 11.15, seção 5.4)', () => {
      /** Pausa a primeira chamada de `executar` do método até `liberar()`; avisa quando ela chega. */
      function pausa() {
        let liberar!: () => void;
        let chegou!: () => void;
        const aberta = new Promise<void>((resolver) => (liberar = resolver));
        const parada = new Promise<void>((resolver) => (chegou = resolver));
        return { aberta, parada, liberar, chegou };
      }
      const semPendenteComConexaoNula = async () => {
        const conexao = await conexaoDe('lanche-pix-ana');
        const pendentes = await pagamentos.countDocuments({
          situacao: 'pendente',
        });
        expect(pendentes > 0 && conexao === null).toBe(false);
      };

      it('a criação parada depois de reservar e a desconexão rodando antes de ela confirmar: 409 e o pagamento pendente gravado', async () => {
        const repositorio = app.get<RepositorioPagamentos>(
          REPOSITORIO_PAGAMENTOS,
          { strict: false },
        );
        const original = repositorio.inserir.bind(repositorio);
        const { aberta, parada, liberar, chegou } = pausa();
        jest
          .spyOn(repositorio, 'inserir')
          .mockImplementationOnce(async (...a) => {
            chegou();
            await aberta;
            return original(...a);
          });

        const criacao = enviar(entrada()).then((r) => r);
        await parada;
        const desconexao = desconectar().then((r) => r);
        await new Promise((resolver) => setTimeout(resolver, 300));
        liberar();
        const [pedido, resposta] = await Promise.all([criacao, desconexao]);

        expect(pedido.status).toBe(201);
        erroDa(resposta, 409, 'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO');
        expect(await pagamentos.countDocuments({ situacao: 'pendente' })).toBe(
          1,
        );
        expect(await conexaoDe('lanche-pix-ana')).not.toBeNull();
        await semPendenteComConexaoNula();
      });

      it('a desconexão parada depois de remover e a criação rodando antes de ela confirmar: 204 e PIX_INDISPONIVEL sem pagamento', async () => {
        const conexaoLoja = app.get<ConexaoPixLoja>(CONEXAO_PIX_LOJA, {
          strict: false,
        });
        const original = conexaoLoja.remover.bind(conexaoLoja);
        const { aberta, parada, liberar, chegou } = pausa();
        jest.spyOn(conexaoLoja, 'remover').mockImplementationOnce(async (t) => {
          await original(t);
          chegou();
          await aberta;
        });

        const desconexao = desconectar().then((r) => r);
        await parada;
        const criacao = enviar(entrada()).then((r) => r);
        await new Promise((resolver) => setTimeout(resolver, 300));
        liberar();
        const [resposta, pedido] = await Promise.all([desconexao, criacao]);

        expect(resposta.status).toBe(204);
        erroDa(pedido, 409, 'PIX_INDISPONIVEL');
        expect(await pagamentos.countDocuments({})).toBe(0);
        expect(await conexaoDe('lanche-pix-ana')).toBeNull();
        await semPendenteComConexaoNula();
      });
    });
  });
});
