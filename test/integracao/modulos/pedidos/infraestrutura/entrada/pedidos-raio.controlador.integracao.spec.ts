import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Types } from 'mongoose';

import {
  categoriaSchema,
  produtoSchema,
  type CriarPedidoEntrada,
  type EnderecoEntrega,
} from '../../../../../../src/contratos';
import { MEDICAO_ROTA } from '../../../../../../src/modulos/entregas/aplicacao/portas/medicao-rota.porta';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import {
  MODELO_CLIENTES,
  type DocumentoCliente,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { MedicaoRotaFalsa } from '../../../../../apoio/medicao-rota.falsa';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

/** Sábado, 14/11/2026, 19:30 em São Paulo; a loja abre no sábado das 18:00 às 23:00. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
// Pontos públicos de São Paulo: Praça da Sé (loja) e Avenida Paulista (cerca de 2,6 km em linha reta).
const SE = { latitude: -23.55052, longitude: -46.63331 };
const PAULISTA = { latitude: -23.56135, longitude: -46.65591 };
const LONGE = { latitude: -23.0, longitude: -46.63331 };
const FAIXAS = [
  { tetoMetros: 3000, taxa: 400 },
  { tetoMetros: 5000, taxa: 800 },
];
const ENDERECO_LOJA = {
  cep: '01001000',
  logradouro: 'Praça da Sé',
  numero: 'S/N',
  complemento: null,
  bairro: 'Sé',
  cidade: 'São Paulo',
  uf: 'SP',
};
const ENDERECO: EnderecoEntrega = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};
const HORARIOS = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [],
  sabado: [{ abertura: '18:00', fechamento: '23:00' }],
};

describe('POST /api/publico/lojas/:slug/pedidos no modo raio (B84; aplicação inteira, rota falsa)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let rota: MedicaoRotaFalsa;
  let pedidos: Model<DocumentoPedido>;
  let clientes: Model<DocumentoCliente>;
  let token: string;
  let produtoId: string;

  const modelo = <D>(nome: string) =>
    app.get<Model<D>>(getModelToken(nome), { strict: false });

  const entrada = (
    pontoEntrega: typeof PAULISTA | null,
    taxaEsperada: number,
    chaveIdempotencia = randomUUID(),
  ): CriarPedidoEntrada => ({
    chaveIdempotencia,
    cliente: { nome: 'Carla', whatsapp: '13999990000' },
    itens: [
      {
        produtoId,
        quantidade: 1,
        observacao: null,
        opcoes: [],
        precoUnitarioEsperado: 2000,
      },
    ],
    entrega: {
      tipo: 'delivery',
      endereco: ENDERECO,
      taxaEsperada,
      ...(pontoEntrega === null ? {} : { pontoEntrega }),
    },
    pagamento: { forma: 'cartao_entrega' },
  });

  const enviar = (corpo: object) =>
    request(app.getHttpServer())
      .post('/api/publico/lojas/lanche-raio-ana/pedidos')
      .send(corpo);

  const configurar = (caminho: string, corpo: object) =>
    painel.chamar('put', caminho, token, corpo);

  beforeAll(async () => {
    rota = new MedicaoRotaFalsa();
    app = await subirAplicacao({}, new RelogioFixo(SABADO_19H30), [
      [MEDICAO_ROTA, rota],
    ]);
    painel = clientePainel(app, '/api/painel');
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_PRODUTOS,
      MODELO_PEDIDOS,
      MODELO_CLIENTES,
    );
    pedidos = modelo(MODELO_PEDIDOS);
    clientes = modelo(MODELO_CLIENTES);
    token = await painel.cadastrar('raio-ana');
    await configurar('/loja/dados', {
      nome: 'Lanche Raio',
      telefone: '11987654321',
      endereco: ENDERECO_LOJA,
      pontoLoja: SE,
    }).expect(200);
    await configurar('/loja/horarios', { horarios: HORARIOS }).expect(200);
    await configurar('/entrega/faixas', { faixas: FAIXAS }).expect(200);
    await configurar('/entrega/modo', { modoEntrega: 'raio' }).expect(200);
    const cardapio = clientePainel(app);
    const categoria = categoriaSchema.parse(
      (await cardapio.chamar('post', '/categorias', token, { nome: 'Lanches' }))
        .body,
    );
    produtoId = produtoSchema.parse(
      (
        await cardapio.chamar('post', '/produtos', token, {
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
    await pedidos.deleteMany({});
    await clientes.deleteMany({});
    rota.chamadas = 0;
    rota.metros = 2600;
  });

  afterAll(async () => {
    await app.close();
  });

  it('grava o cálculo completo no pedido e o ponto no endereço do cliente; mudar as faixas ou o modo depois não altera o pedido (p13, p20)', async () => {
    const resposta = await enviar(entrada(PAULISTA, 400));
    expect(resposta.status).toBe(201);

    const esperado = {
      modo: 'raio',
      bairro: null,
      cidade: null,
      distanciaMetros: 2600,
      faixaTetoMetros: 3000,
      origemMedicao: 'rota',
      pontoEntrega: PAULISTA,
    };
    expect(await pedidos.findOne({}).lean()).toMatchObject({
      taxaEntrega: 400,
      total: 2400,
      calculoEntrega: esperado,
    });
    const [cliente] = await clientes.find({}).lean();
    expect(cliente.enderecos[0].pontoEntrega).toEqual(PAULISTA);

    await configurar('/entrega/faixas', {
      faixas: [{ tetoMetros: 1000, taxa: 100 }],
    }).expect(200);
    await configurar('/entrega/modo', { modoEntrega: 'bairro' }).expect(200);
    expect(await pedidos.findOne({}).lean()).toMatchObject({
      taxaEntrega: 400,
      calculoEntrega: esperado,
    });
    await configurar('/entrega/faixas', { faixas: FAIXAS }).expect(200);
    await configurar('/entrega/modo', { modoEntrega: 'raio' }).expect(200);
  });

  it('rota fora do ar: mede por contingência e grava a origem', async () => {
    rota.metros = null;

    expect((await enviar(entrada(PAULISTA, 800))).status).toBe(201);

    expect(await pedidos.findOne({}).lean()).toMatchObject({
      calculoEntrega: { origemMedicao: 'contingencia', faixaTetoMetros: 5000 },
    });
  });

  it('409 TAXA_ENTREGA_ALTERADA com os dois valores; 422 fora do raio; 409 sem o ponto; nada é gravado', async () => {
    const alterada = erroDa(
      await enviar(entrada(PAULISTA, 300)),
      409,
      'TAXA_ENTREGA_ALTERADA',
    );
    expect(alterada.mensagem).toBe(
      'A taxa de entrega mudou de R$ 3,00 para R$ 4,00. Confira e finalize de novo.',
    );
    erroDa(await enviar(entrada(LONGE, 400)), 422, 'ENDERECO_FORA_DO_RAIO');
    erroDa(await enviar(entrada(null, 400)), 409, 'MODO_ENTREGA_DIFERENTE');
    expect(await pedidos.countDocuments()).toBe(0);
    expect(await clientes.countDocuments()).toBe(0);
  });

  it('RNF10: a mesma chave de novo devolve o pedido sem medir a rota nem conferir a taxa', async () => {
    const chave = randomUUID();
    const primeiro = await enviar(entrada(PAULISTA, 400, chave));
    expect(primeiro.status).toBe(201);

    const repetido = await enviar(entrada(PAULISTA, 1, chave));

    expect(repetido.status).toBe(201);
    expect(repetido.body).toEqual(primeiro.body);
    expect(rota.chamadas).toBe(1);
    expect(await pedidos.countDocuments()).toBe(1);
  });

  it('S6-10: o endereço repetido troca o ponto salvo pelo do pedido mais recente', async () => {
    const maisPerto = { latitude: -23.5612, longitude: -46.6561 };
    await enviar(entrada(PAULISTA, 400));

    expect((await enviar(entrada(maisPerto, 400))).status).toBe(201);

    const [cliente] = await clientes.find({}).lean();
    expect(cliente.enderecos).toHaveLength(1);
    expect(cliente.enderecos[0].pontoEntrega).toEqual(maisPerto);
    expect(new Types.ObjectId(String(cliente._id))).toBeDefined();
  });
});
