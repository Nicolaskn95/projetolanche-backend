import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Connection, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { getConnectionToken } from '@nestjs/mongoose';

import {
  faturamentoMesSchema,
  listaClientesSchema,
  historicoPedidosClienteSchema,
  metricasPlataformaSchema,
} from '../../../../../../src/contratos';
import {
  CUPONS_PARA_PEDIDO,
  type CuponsParaPedido,
} from '../../../../../../src/modulos/cupons/aplicacao/portas/cupons-para-pedido.porta';
import {
  MODELO_USOS_CUPOM,
  type DocumentoUsoCupom,
} from '../../../../../../src/modulos/cupons/infraestrutura/saida/usos-cupom.esquema';
import {
  MODELO_CLIENTES,
  type DocumentoCliente,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';

const NOME = 'Zulmira Testadora';
const WHATSAPP = '13900001234';
const RUA = 'Rua Zulmira Fictícia';
const OBSERVACAO = 'sem cebola, portão azul';
const ENDERECO = {
  cep: '11010000',
  logradouro: RUA,
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};

describe('DELETE /api/painel/clientes/:clienteId (RNF09, E7-1 a E7-3 a; aplicação inteira, MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let clientes: Model<DocumentoCliente>;
  let pedidos: Model<DocumentoPedido>;
  let usos: Model<DocumentoUsoCupom>;
  let ana: string;
  let beto: string;
  let tenantAna: string;
  let tenantBeto: string;
  let sequencia = 0;

  async function tenantDe(token: string): Promise<string> {
    const resposta = await clientePainel(app, '/api/painel/loja').chamar(
      'get',
      '',
      token,
    );
    return (resposta.body as { id: string }).id;
  }

  async function gravarCliente(
    tenantId: string,
    whatsapp = WHATSAPP,
  ): Promise<string> {
    const documento = await clientes.create({
      tenantId: new Types.ObjectId(tenantId),
      nome: NOME,
      whatsapp,
      enderecos: [ENDERECO],
      totalPedidos: 2,
      ultimoPedidoEm: new Date('2026-11-10T12:00:00.000Z'),
    } as unknown as DocumentoCliente);
    return documento._id.toHexString();
  }

  async function gravarPedido(
    tenantId: string,
    clienteId: string,
    status: DocumentoPedido['status'],
    total = 3000,
    motivoCancelamento: string | null = null,
  ): Promise<string> {
    sequencia += 1;
    const { id: _id, ...base } = pedidoDeTeste({
      numero: sequencia,
      status,
      total,
      tipo: 'delivery',
      tokenAcompanhamento: `${'Ab_-'.repeat(10)}${String(sequencia).padStart(3, '0')}`,
      motivoCancelamento,
      chaveIdempotencia: `chave-${sequencia}`,
    });
    const documento = await pedidos.create({
      ...base,
      tenantId: new Types.ObjectId(tenantId),
      clienteId: new Types.ObjectId(clienteId),
      cliente: { nome: NOME, whatsapp: WHATSAPP },
      endereco: ENDERECO,
      criadoEm: new Date('2026-11-10T12:00:00.000Z'),
      concluidoEm:
        status === 'concluido' ? new Date('2026-11-10T13:00:00.000Z') : null,
      itens: [
        {
          produtoId: new Types.ObjectId(),
          nome: 'X-Burger',
          precoUnitario: 1500,
          quantidade: 2,
          observacao: OBSERVACAO,
          opcoes: [],
          total: 3000,
        },
      ],
    } as unknown as DocumentoPedido);
    return documento._id.toHexString();
  }

  async function gravarUso(
    tenantId: string,
    cupomId: Types.ObjectId,
    pedidoId: string,
    clienteWhatsapp: string,
  ) {
    await usos.create({
      tenantId: new Types.ObjectId(tenantId),
      cupomId,
      pedidoId: new Types.ObjectId(pedidoId),
      clienteWhatsapp,
      umUsoPorCliente: true,
    });
  }

  const excluir = (id: string, token = ana) =>
    painel.chamar('delete', `/${id}`, token);

  /** Todos os documentos da loja em todas as coleções, como texto: o que a exclusão não pode deixar. */
  async function textoDaLoja(tenantId: string): Promise<string> {
    const conexao = app.get<Connection>(getConnectionToken(), {
      strict: false,
    });
    const nomes = (await conexao.db!.listCollections().toArray()).map(
      ({ name }) => name,
    );
    const partes: string[] = [];
    for (const nome of nomes) {
      const docs = await conexao
        .db!.collection(nome)
        .find({ tenantId: new Types.ObjectId(tenantId) })
        .toArray();
      partes.push(JSON.stringify(docs));
    }
    return partes.join('\n');
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/clientes');
    clientes = app.get(getModelToken(MODELO_CLIENTES), { strict: false });
    pedidos = app.get(getModelToken(MODELO_PEDIDOS), { strict: false });
    usos = app.get(getModelToken(MODELO_USOS_CUPOM), { strict: false });
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_CLIENTES, MODELO_PEDIDOS, MODELO_USOS_CUPOM);
    ana = await painel.cadastrar('exc-ana');
    beto = await painel.cadastrar('exc-beto');
    tenantAna = await tenantDe(ana);
    tenantBeto = await tenantDe(beto);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('401 sem token de acesso e 403 para o Super Admin', async () => {
    erroDa(
      await painel.chamar('delete', `/${INEXISTENTE}`),
      401,
      'NAO_AUTENTICADO',
    );
    erroDa(
      await painel.chamar('delete', `/${INEXISTENTE}`, tokenSuperAdmin()),
      403,
      'ACESSO_NEGADO',
    );
  });

  it('RNF09: 204, e nenhum documento da loja guarda mais o nome, o WhatsApp, a rua nem as observações; o resto do pedido fica', async () => {
    const cliente = await gravarCliente(tenantAna);
    const pedido = await gravarPedido(tenantAna, cliente, 'concluido');
    await gravarUso(tenantAna, new Types.ObjectId(), pedido, WHATSAPP);
    expect(await textoDaLoja(tenantAna)).toContain(WHATSAPP);

    const resposta = await excluir(cliente);

    expect(resposta.status).toBe(204);
    const texto = await textoDaLoja(tenantAna);
    for (const dado of [NOME, WHATSAPP, RUA, OBSERVACAO]) {
      expect(texto).not.toContain(dado);
    }
    expect(await pedidos.findById(pedido).lean()).toMatchObject({
      numero: sequencia,
      total: 3000,
      status: 'concluido',
      formaPagamento: 'cartao_entrega',
      cliente: { nome: null, whatsapp: null },
      endereco: null,
      itens: [{ nome: 'X-Burger', precoUnitario: 1500, observacao: null }],
    });
    expect(await clientes.findById(cliente).lean()).toMatchObject({
      nome: null,
      whatsapp: null,
      enderecos: [],
      totalPedidos: 2,
      anonimizadoEm: expect.any(Date) as Date,
    });
  });

  it('G2: a página pública pelo token não mostra mais o motivo do cancelamento, só o status', async () => {
    const cliente = await gravarCliente(tenantAna);
    const motivo = 'Sem entrega para Zulmira';
    const pedido = await gravarPedido(
      tenantAna,
      cliente,
      'recusado',
      3000,
      motivo,
    );
    const { tokenAcompanhamento } = (await pedidos.findById(pedido).lean())!;
    const pagina = () =>
      request(app.getHttpServer()).get(
        `/api/publico/lojas/lanche-exc-ana/pedidos/${tokenAcompanhamento}`,
      );
    expect((await pagina()).body).toMatchObject({ motivoCancelamento: motivo });

    expect((await excluir(cliente)).status).toBe(204);

    const depois = await pagina();
    expect(depois.status).toBe(200);
    expect(depois.body).toMatchObject({
      status: 'recusado',
      motivoCancelamento: null,
    });
    expect(await textoDaLoja(tenantAna)).not.toContain(motivo);
  });

  it.each([
    'aguardando_pagamento',
    'novo',
    'confirmado',
    'em_preparo',
    'saiu_para_entrega',
    'pronto_para_retirada',
  ] as const)(
    'E7-3 a: com um pedido em %s responde CLIENTE_COM_PEDIDO_EM_ANDAMENTO e nada muda',
    async (status) => {
      const cliente = await gravarCliente(tenantAna);
      await gravarPedido(tenantAna, cliente, 'concluido');
      await gravarPedido(tenantAna, cliente, status);

      erroDa(await excluir(cliente), 409, 'CLIENTE_COM_PEDIDO_EM_ANDAMENTO');

      const texto = await textoDaLoja(tenantAna);
      for (const dado of [NOME, WHATSAPP, RUA, OBSERVACAO]) {
        expect(texto).toContain(dado);
      }
      expect(
        (await clientes.findById(cliente).lean())?.anonimizadoEm,
      ).toBeNull();
    },
  );

  it('E7-3 a: com a loja bloqueada (painel somente leitura) a exclusão funciona', async () => {
    const cliente = await gravarCliente(tenantAna);
    await gravarPedido(tenantAna, cliente, 'cancelado');
    await app
      .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
      .updateMany({}, { situacao: 'bloqueada' });

    expect((await excluir(cliente)).status).toBe(204);
  });

  it('E7-2 a: o cliente sai da lista e do histórico, e o mesmo número volta a usar o cupom, sem colidir com outro uso anonimizado', async () => {
    const cupom = new Types.ObjectId();
    const carla = await gravarCliente(tenantAna);
    const dani = await gravarCliente(tenantAna, '13900005678');
    const pedidoCarla = await gravarPedido(tenantAna, carla, 'concluido');
    const pedidoDani = await gravarPedido(tenantAna, dani, 'concluido');
    await gravarUso(tenantAna, cupom, pedidoCarla, WHATSAPP);
    await gravarUso(tenantAna, cupom, pedidoDani, '13900005678');

    expect((await excluir(carla)).status).toBe(204);
    expect((await excluir(dani)).status).toBe(204);

    const lista = await painel.chamar('get', '', ana);
    expect(listaClientesSchema.parse(lista.body).clientes).toEqual([]);
    erroDa(
      await painel.chamar('get', `/${carla}/pedidos`, ana),
      404,
      'CLIENTE_NAO_ENCONTRADO',
    );
    expect(
      await usos.countDocuments({ clienteWhatsapp: { $exists: true } }),
    ).toBe(0);
    expect(await usos.countDocuments({})).toBe(2);
    const novo = await gravarCliente(tenantAna);
    expect(novo).not.toBe(carla);
    const novoPedido = await gravarPedido(tenantAna, novo, 'novo');
    await expect(
      gravarUso(tenantAna, cupom, novoPedido, WHATSAPP),
    ).resolves.toBeUndefined();
    const historico = await painel.chamar('get', `/${novo}/pedidos`, ana);
    expect(
      historicoPedidosClienteSchema.parse(historico.body).pedidos,
    ).toHaveLength(1);
  });

  it('RF13 e RF34: o faturamento do mês e as métricas da plataforma dão o mesmo número antes e depois', async () => {
    const cliente = await gravarCliente(tenantAna);
    await gravarPedido(tenantAna, cliente, 'concluido', 3000);
    await gravarPedido(tenantAna, cliente, 'cancelado', 1200);
    const lerFaturamento = async () =>
      faturamentoMesSchema.parse(
        (
          await clientePainel(app, '/api/painel/faturamento').chamar(
            'get',
            '?mes=2026-11',
            ana,
          )
        ).body,
      );
    const lerMetricas = async () =>
      metricasPlataformaSchema.parse(
        (
          await clientePainel(app, '/api/admin/metricas').chamar(
            'get',
            '',
            tokenSuperAdmin(),
          )
        ).body,
      );
    const faturamentoAntes = await lerFaturamento();
    const metricasAntes = await lerMetricas();
    expect(faturamentoAntes.totalMes.faturamento).toBe(3000);

    expect((await excluir(cliente)).status).toBe(204);

    expect(await lerFaturamento()).toEqual(faturamentoAntes);
    expect(await lerMetricas()).toEqual(metricasAntes);
  });

  it('falha no meio desfaz tudo: nenhum documento fica pela metade', async () => {
    const cliente = await gravarCliente(tenantAna);
    const pedido = await gravarPedido(tenantAna, cliente, 'concluido');
    await gravarUso(tenantAna, new Types.ObjectId(), pedido, WHATSAPP);
    jest
      .spyOn(
        app.get<CuponsParaPedido>(CUPONS_PARA_PEDIDO, { strict: false }),
        'anonimizarUsos',
      )
      .mockRejectedValue(new Error('falha simulada'));

    expect((await excluir(cliente)).status).toBe(500);

    const texto = await textoDaLoja(tenantAna);
    for (const dado of [NOME, WHATSAPP, RUA, OBSERVACAO]) {
      expect(texto).toContain(dado);
    }
    expect((await clientes.findById(cliente).lean())?.anonimizadoEm).toBeNull();
  });

  it('RNF14: o cliente de outra loja responde CLIENTE_NAO_ENCONTRADO sem mudar nada; repetir a exclusão também', async () => {
    const doBeto = await gravarCliente(tenantBeto);
    await gravarPedido(tenantBeto, doBeto, 'concluido');
    const daAna = await gravarCliente(tenantAna);

    erroDa(await excluir(doBeto), 404, 'CLIENTE_NAO_ENCONTRADO');
    expect(await textoDaLoja(tenantBeto)).toContain(WHATSAPP);

    expect((await excluir(daAna)).status).toBe(204);
    erroDa(await excluir(daAna), 404, 'CLIENTE_NAO_ENCONTRADO');
    expect(await textoDaLoja(tenantBeto)).toContain(NOME);
  });

  it('um id que não é identificador responde VALIDACAO', async () => {
    erroDa(await excluir('abc'), 400, 'VALIDACAO');
  });
});
