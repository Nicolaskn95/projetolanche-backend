import { randomUUID } from 'node:crypto';

import { getQueueToken } from '@nestjs/bullmq';
import { Logger, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cardapioPublicoSchema,
  categoriaSchema,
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
import { NOMES_FILAS } from '../../../../../../src/compartilhado/filas/filas';
import {
  EMISSOR_TEMPO_REAL,
  type EmissorTempoReal,
} from '../../../../../../src/compartilhado/tempo-real/emissor-tempo-real.porta';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import { MODELO_CLIENTES } from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { CATALOGO_PROVEDORES_PIX } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/catalogo-provedores-pix.porta';
import { CatalogoProvedoresPixFixo } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/catalogo-provedores-pix.fixo';
import { MODELO_CONFIGURACOES_PLATAFORMA } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/configuracoes-plataforma.esquema';
import {
  MODELO_PAGAMENTOS,
  type DocumentoPagamento,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/pagamentos.esquema';
import { ProvedorPixMercadoPago } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/provedor-pix.mercado-pago';
import { ProvedorPixPagBank } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/provedor-pix.pagbank';
import { ExpirarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import { MODELO_CONTADORES } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/contadores.esquema';
import { MODELO_PEDIDOS } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

/** Sábado, 14/11/2026, 19:30 em São Paulo; a loja abre no sábado das 18:00 às 23:00. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
const SEM_DIA = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [],
};
/** CPF fictício, válido pelos dígitos verificadores (seção 9.8 de ambiente.md). */
const CPF = '52998224725';
const ID_PEDIDO_PAGBANK = 'ORDE_00000000-0000-0000-0000-0000000000b1';
const ID_COBRANCA_PAGBANK = 'CHAR_00000000-0000-0000-0000-0000000000b1';
const COPIA_E_COLA = '00020126ficticio6304ABCD';
const SLUG = 'lanche-pagbank-ana';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;

describe('pedido com PIX do PagBank (aplicação inteira, MongoDB, Redis e PagBank simulado; R5-5, R5-6, S5-11)', () => {
  let app: INestApplication<App>;
  let simulado: Simulado;
  let painel: ReturnType<typeof clientePainel>;
  let lojas: Model<{ slug: string; provedorPix: object | null }>;
  let pagamentos: Model<DocumentoPagamento>;
  let cifrador: Cifrador;
  let tokenAna: string;
  let burger: string;
  let emitir: jest.SpyInstance;
  let registros: jest.SpyInstance[];

  const modelo = <D>(nome: string) =>
    app.get<Model<D>>(getModelToken(nome), { strict: false });
  const contar = (nome: string) => modelo(nome).countDocuments();
  const configuracoes = () => modelo<object>(MODELO_CONFIGURACOES_PLATAFORMA);
  const plataformaNo = (provedor: 'pagbank' | 'mercado_pago', ativo = true) =>
    configuracoes().updateOne(
      { chave: 'pix' },
      { $set: { ativo, provedor, atualizadoEm: new Date() } },
      { upsert: true },
    );

  async function conectarLoja(provedor: 'pagbank' | 'mercado_pago') {
    await lojas.updateOne(
      { slug: SLUG },
      {
        $set: {
          provedorPix: {
            provedor,
            idConta: 'ACCO_1',
            tokenAcessoCifrado: cifrador.cifrar('token-da-loja'),
            tokenRenovacaoCifrado: cifrador.cifrar('renovacao-da-loja'),
            expiraEm: new Date('2027-05-20T00:00:00.000Z'),
            conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
            credenciaisRecusadasEm: null,
          },
        },
      },
    );
  }

  const pedidoDoPagBank = (cobrancas: object[]) => ({
    id: ID_PEDIDO_PAGBANK,
    charges: cobrancas,
  });
  const cobrancaPaga = (status: string, pago: number, devolvido = 0) => ({
    id: ID_COBRANCA_PAGBANK,
    status,
    amount: { value: 4000, summary: { paid: pago, refunded: devolvido } },
    payment_method: { type: 'PIX' },
  });
  const pagbankResponde = (cobrancas: object[]) =>
    simulado.responder('GET', `/orders/${ID_PEDIDO_PAGBANK}`, {
      status: 200,
      corpo: pedidoDoPagBank(cobrancas),
    });
  const pagbankCria = () =>
    simulado.responder('POST', '/orders', {
      status: 201,
      corpo: {
        id: ID_PEDIDO_PAGBANK,
        qr_codes: [{ id: 'QRCO_1', text: COPIA_E_COLA }],
        charges: [],
      },
    });

  const entrada = (
    pagamento: CriarPedidoEntrada['pagamento'] = { forma: 'pix', cpf: CPF },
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
    pagamento,
  });
  const enviar = (corpo: object) =>
    request(app.getHttpServer())
      .post(`/api/publico/lojas/${SLUG}/pedidos`)
      .send(corpo);
  async function criado(corpo: object): Promise<PedidoPublico> {
    const resposta = await enviar(corpo);
    expect(resposta.status).toBe(201);
    return pedidoPublicoSchema.parse(resposta.body);
  }
  const cardapio = async () =>
    cardapioPublicoSchema.parse(
      (
        await request(app.getHttpServer())
          .get(`/api/publico/lojas/${SLUG}/cardapio`)
          .expect(200)
      ).body,
    );
  const statusDoPedido = async () =>
    (await modelo<{ status: string }>(MODELO_PEDIDOS).findOne({}).lean())
      ?.status;
  const aguardar = async (condicao: () => Promise<boolean>) => {
    for (let i = 0; i < 100 && !(await condicao()); i += 1) {
      await new Promise((resolver) => setTimeout(resolver, 50));
    }
  };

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

  /** Tudo que o sistema grava, enfileira ou escreve depois de um pedido, em texto, para buscar o CPF. */
  async function tudoQueFoiGuardado(): Promise<string> {
    const filas = await Promise.all(
      NOMES_FILAS.map(async (nome) =>
        app
          .get<Queue>(getQueueToken(nome), { strict: false })
          .getJobs(['waiting', 'delayed', 'active', 'completed', 'failed']),
      ),
    );
    return JSON.stringify({
      pedidos: await modelo(MODELO_PEDIDOS).find({}).lean(),
      clientes: await modelo(MODELO_CLIENTES).find({}).lean(),
      pagamentos: await pagamentos.find({}).lean(),
      filas: filas.flat().map((job): unknown => [job.name, job.data]),
      eventos: emitir.mock.calls as unknown[],
      registros: registros.map((r) => r.mock.calls as unknown[]),
    });
  }

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
    const relogio = new RelogioFixo(SABADO_19H30);
    const base = lerConfiguracao(process.env);
    const configuracao: Configuracao = {
      ...base,
      mercadoPago: { ...base.mercadoPago, urlApi: simulado.url },
      pagBank: { ...base.pagBank, urlApi: simulado.url },
    };
    app = await subirAplicacao(configuracao, relogio, [
      [
        CATALOGO_PROVEDORES_PIX,
        new CatalogoProvedoresPixFixo([
          new ProvedorPixMercadoPago(configuracao.mercadoPago, relogio, 500),
          new ProvedorPixPagBank(configuracao.pagBank, relogio, 500),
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
    cifrador = app.get(CIFRADOR, { strict: false });
    tokenAna = await lojaAberta('pagbank-ana');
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
  });

  beforeEach(async () => {
    for (const nome of [MODELO_PEDIDOS, MODELO_CLIENTES, MODELO_CONTADORES]) {
      await modelo(nome).deleteMany({});
    }
    await pagamentos.deleteMany({});
    await configuracoes().deleteMany({});
    for (const nome of NOMES_FILAS) {
      await app
        .get<Queue>(getQueueToken(nome), { strict: false })
        .obliterate({ force: true });
    }
    await plataformaNo('pagbank');
    await conectarLoja('pagbank');
    simulado.limpar();
    pagbankCria();
    emitir = jest.spyOn(
      app.get<EmissorTempoReal>(EMISSOR_TEMPO_REAL, { strict: false }),
      'emitir',
    );
    registros = (['log', 'warn', 'error', 'debug', 'verbose'] as const).map(
      (nivel) => jest.spyOn(Logger.prototype, nivel),
    );
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await configuracoes().deleteMany({});
    await app.close();
    await simulado.fechar();
  });

  describe('RF04 e R5-5: pixExigeCpf no cardápio público', () => {
    it('plataforma e conexão no PagBank: true', async () => {
      expect((await cardapio()).loja).toMatchObject({
        pixDisponivel: true,
        pixExigeCpf: true,
      });
    });

    it('plataforma e conexão no Mercado Pago: PIX disponível e pixExigeCpf false', async () => {
      await plataformaNo('mercado_pago');
      await conectarLoja('mercado_pago');

      expect((await cardapio()).loja).toMatchObject({
        pixDisponivel: true,
        pixExigeCpf: false,
      });
    });

    it('PIX indisponível (loja no outro provedor ou plataforma desligada): pixExigeCpf false', async () => {
      await plataformaNo('mercado_pago');
      expect((await cardapio()).loja).toMatchObject({
        pixDisponivel: false,
        pixExigeCpf: false,
      });
      await plataformaNo('pagbank', false);
      expect((await cardapio()).loja.pixExigeCpf).toBe(false);
    });
  });

  describe('CPF do pagador', () => {
    it('sem CPF com o PagBank: CPF_PAGADOR_OBRIGATORIO em pagamento.cpf, sem chamar o PagBank nem gravar nada', async () => {
      const resposta = await enviar(entrada({ forma: 'pix' }));

      const erro = erroDa(resposta, 422, 'CPF_PAGADOR_OBRIGATORIO');
      expect(erro.detalhes.map(({ campo }) => campo)).toEqual([
        'pagamento.cpf',
      ]);
      expect(simulado.recebidas).toEqual([]);
      expect(await contar(MODELO_PEDIDOS)).toBe(0);
      expect(await contar(MODELO_CLIENTES)).toBe(0);
      expect(await contar(MODELO_CONTADORES)).toBe(0);
      expect(await contar(MODELO_PAGAMENTOS)).toBe(0);
    });

    it('S5-11: com CPF, o PagBank o recebe em customer.tax_id e ele não aparece em banco, filas, resposta, evento nem log', async () => {
      const resposta = await enviar(entrada());

      expect(resposta.status).toBe(201);
      const pedido = pedidoPublicoSchema.parse(resposta.body);
      expect(pedido.pix?.copiaECola).toBe(COPIA_E_COLA);
      const enviada = simulado.recebidas.find(
        ({ caminho }) => caminho === '/orders',
      );
      expect(enviada?.cabecalhos['authorization']).toBe('Bearer token-da-loja');
      expect(enviada?.corpo).toMatchObject({
        customer: { name: 'Carla', tax_id: CPF },
        qr_codes: [{ amount: { value: 4000 } }],
      });
      expect(JSON.stringify(resposta.body)).not.toContain(CPF);
      expect(await tudoQueFoiGuardado()).not.toContain(CPF);
      expect((await pagamentos.findOne({}).lean())?.provedor).toBe('pagbank');
    });

    it('S5-11: o PagBank recusa o CPF (400 com o CPF no corpo): PROVEDOR_PIX_INDISPONIVEL, nada gravado e o CPF fora do log e da resposta', async () => {
      simulado.responder('POST', '/orders', {
        status: 400,
        corpo: { error_messages: [{ description: `invalid ${CPF}` }] },
      });

      const resposta = await enviar(entrada());

      erroDa(resposta, 503, 'PROVEDOR_PIX_INDISPONIVEL');
      expect(JSON.stringify(resposta.body)).not.toContain(CPF);
      expect(await contar(MODELO_PEDIDOS)).toBe(0);
      expect(await tudoQueFoiGuardado()).not.toContain(CPF);
    });

    it('Mercado Pago: o CPF enviado é descartado e não vai no corpo da cobrança', async () => {
      await plataformaNo('mercado_pago');
      await conectarLoja('mercado_pago');
      simulado.responder('POST', '/v1/orders', {
        status: 201,
        corpo: {
          id: '1234567890',
          transactions: {
            payments: [{ id: 'PAY1', payment_method: { qr_code: 'qr' } }],
          },
        },
      });

      expect((await enviar(entrada())).status).toBe(201);

      const enviada = simulado.recebidas.find(
        ({ caminho }) => caminho === '/v1/orders',
      );
      expect(JSON.stringify(enviada?.corpo)).not.toContain(CPF);
      expect(await tudoQueFoiGuardado()).not.toContain(CPF);
    });
  });

  describe('R5-6: notificação, reconsulta e confirmação', () => {
    const notificar = (id = ID_PEDIDO_PAGBANK) =>
      request(app.getHttpServer())
        .post('/api/webhooks/pix/pagbank')
        .set('content-type', 'application/json')
        .send({ id });

    it('pagar o PIX: a notificação leva à reconsulta com o token da loja e o pedido vira Novo', async () => {
      await criado(entrada());
      pagbankResponde([cobrancaPaga('PAID', 4000)]);

      expect((await notificar()).status).toBe(200);
      await aguardar(async () => (await statusDoPedido()) === 'novo');

      expect(await statusDoPedido()).toBe('novo');
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('aprovado');
      const consulta = simulado.recebidas.find(
        ({ metodo, caminho }) =>
          metodo === 'GET' && caminho === `/orders/${ID_PEDIDO_PAGBANK}`,
      );
      expect(consulta?.cabecalhos['authorization']).toBe(
        'Bearer token-da-loja',
      );
    });

    it('notificação forjada de um pedido que a API diz não pago: nada muda', async () => {
      await criado(entrada());
      pagbankResponde([]);

      expect((await notificar()).status).toBe(200);
      await new Promise((resolver) => setTimeout(resolver, 300));

      expect(await statusDoPedido()).toBe('aguardando_pagamento');
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('pendente');
    });

    it('id desconhecido: 200 sem consultar o PagBank', async () => {
      await criado(entrada());
      simulado.limpar();

      expect(
        (await notificar('ORDE_00000000-0000-0000-0000-0000000000ff')).status,
      ).toBe(200);
      await new Promise((resolver) => setTimeout(resolver, 200));

      expect(simulado.recebidas).toEqual([]);
    });
  });

  describe('expiração e estorno', () => {
    it('expiração: sem pagamento, o job expira o pagamento e cancela o pedido', async () => {
      await criado(entrada());
      const pagamento = (await pagamentos.findOne({}).lean())!;
      pagbankResponde([]);

      const resultado = await app
        .get(ExpirarPagamentoPix, { strict: false })
        .executar(
          tenantIdDe(pagamento.tenantId.toHexString()),
          pagamento._id.toHexString(),
        );

      expect(resultado.tipo).toBe('expirado');
      expect(await statusDoPedido()).toBe('cancelado');
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('expirado');
    });

    it('recusa de pedido pago: estorna pela cobrança do pedido e o pagamento passa a estornado', async () => {
      await criado(entrada());
      await pagamentos.updateOne({}, { $set: { situacao: 'aprovado' } });
      const pedido = await modelo<{ _id: { toHexString(): string } }>(
        MODELO_PEDIDOS,
      ).findOneAndUpdate({}, { $set: { status: 'novo' } });
      pagbankResponde([cobrancaPaga('PAID', 4000)]);
      simulado.responder('POST', `/charges/${ID_COBRANCA_PAGBANK}/cancel`, {
        status: 201,
        corpo: {},
      });

      const resposta = await request(app.getHttpServer())
        .post(`/api/painel/pedidos/${pedido!._id.toHexString()}/recusa`)
        .set('Authorization', `Bearer ${tokenAna}`)
        .send({ motivo: 'Acabou o pão.' });

      expect(resposta.status).toBe(200);
      await aguardar(
        async () =>
          (await pagamentos.findOne({}).lean())?.situacao === 'estornado',
      );
      expect((await pagamentos.findOne({}).lean())?.situacao).toBe('estornado');
      const cancelamento = simulado.recebidas.find(
        ({ caminho }) => caminho === `/charges/${ID_COBRANCA_PAGBANK}/cancel`,
      );
      expect(cancelamento?.corpo).toEqual({ amount: { value: 4000 } });
    });
  });
});
