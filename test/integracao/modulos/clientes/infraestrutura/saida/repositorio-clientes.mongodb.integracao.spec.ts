import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import type { EnderecoEntrega } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ClientesModule } from '../../../../../../src/modulos/clientes/clientes.module';
import {
  REPOSITORIO_CLIENTES,
  type RepositorioClientes,
} from '../../../../../../src/modulos/clientes/aplicacao/portas/repositorio-clientes.porta';
import {
  MODELO_CLIENTES,
  type DocumentoCliente,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const WHATSAPP = '13999990000';
const CASA: EnderecoEntrega = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: null,
};
const OUTRA: EnderecoEntrega = {
  ...CASA,
  numero: '20',
  complemento: 'Fundos',
  pontoReferencia: 'Portão azul',
  uf: 'SP',
};
const PRIMEIRO = new Date('2026-11-20T22:00:00.000Z');
const SEGUNDO = new Date('2026-11-21T22:00:00.000Z');

describe('RepositorioClientesMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioClientes;
  let modelo: Model<DocumentoCliente>;

  beforeAll(async () => {
    modulo = await compilarComBanco(ClientesModule);
    repositorio = modulo.get(REPOSITORIO_CLIENTES, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_CLIENTES), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_CLIENTES);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('cria o cliente no primeiro pedido e o atualiza nos seguintes, com cada endereço com _id próprio', async () => {
    const id = await repositorio.registrarPedido(ANA, WHATSAPP, {
      nome: 'Carla',
      ultimoPedidoEm: PRIMEIRO,
      enderecosNovos: [{ ...CASA, pontoEntrega: null }],
      pontoDoRepetido: null,
    });
    expect(
      await repositorio.registrarPedido(ANA, WHATSAPP, {
        nome: 'Carla Souza',
        ultimoPedidoEm: SEGUNDO,
        enderecosNovos: [{ ...OUTRA, pontoEntrega: null }],
        pontoDoRepetido: null,
      }),
    ).toBe(id);

    const [documento] = await modelo.find({}).lean();
    expect(documento).toMatchObject({
      nome: 'Carla Souza',
      whatsapp: WHATSAPP,
      totalPedidos: 2,
      ultimoPedidoEm: SEGUNDO,
      anonimizadoEm: null,
    });
    expect(documento._id.toHexString()).toBe(id);
    expect(documento.tenantId.toHexString()).toBe(ANA);
    expect(documento.enderecos.map((e) => typeof e._id.toHexString())).toEqual([
      'string',
      'string',
    ]);
    expect(await repositorio.enderecosDe(ANA, WHATSAPP)).toEqual([CASA, OUTRA]);
  });

  it('p13, S6-10: grava o ponto no endereço novo e, no repetido, troca só o ponto do mesmo CEP, número e complemento', async () => {
    const ponto = { latitude: -23.9608, longitude: -46.3336 };
    const maisRecente = { latitude: -23.9612, longitude: -46.3341 };
    await repositorio.registrarPedido(ANA, WHATSAPP, {
      nome: 'Carla',
      ultimoPedidoEm: PRIMEIRO,
      enderecosNovos: [
        { ...CASA, pontoEntrega: ponto },
        { ...OUTRA, pontoEntrega: ponto },
      ],
      pontoDoRepetido: null,
    });

    await repositorio.registrarPedido(ANA, WHATSAPP, {
      nome: 'Carla',
      ultimoPedidoEm: SEGUNDO,
      enderecosNovos: [],
      pontoDoRepetido: {
        cep: CASA.cep,
        numero: CASA.numero,
        complemento: CASA.complemento,
        pontoEntrega: maisRecente,
      },
    });

    const [documento] = await modelo.find({}).lean();
    expect(documento.totalPedidos).toBe(2);
    expect(documento.enderecos.map((e) => e.pontoEntrega)).toEqual([
      maisRecente,
      ponto,
    ]);
    expect(documento.enderecos).toHaveLength(2);
  });

  it('sem cliente com o WhatsApp: nenhum endereço', async () => {
    expect(await repositorio.enderecosDe(ANA, WHATSAPP)).toEqual([]);
  });

  it('RNF14: cliente de outra loja não é lido nem alterado', async () => {
    const deAna = await repositorio.registrarPedido(ANA, WHATSAPP, {
      nome: 'Carla',
      ultimoPedidoEm: PRIMEIRO,
      enderecosNovos: [{ ...CASA, pontoEntrega: null }],
      pontoDoRepetido: null,
    });

    expect(await repositorio.enderecosDe(BETO, WHATSAPP)).toEqual([]);
    const deBeto = await repositorio.registrarPedido(BETO, WHATSAPP, {
      nome: 'Outra Carla',
      ultimoPedidoEm: SEGUNDO,
      enderecosNovos: [],
      pontoDoRepetido: null,
    });

    expect(deBeto).not.toBe(deAna);
    const daAna = await modelo.findById(deAna).lean();
    expect(daAna).toMatchObject({
      nome: 'Carla',
      totalPedidos: 1,
      ultimoPedidoEm: PRIMEIRO,
    });
    expect(await repositorio.enderecosDe(ANA, WHATSAPP)).toEqual([CASA]);
  });

  describe('lista e busca do painel (RF13)', () => {
    const registrar = (
      tenantId: typeof ANA,
      whatsapp: string,
      ultimoPedidoEm: Date,
    ) =>
      repositorio.registrarPedido(tenantId, whatsapp, {
        nome: `Nome ${whatsapp}`,
        ultimoPedidoEm,
        enderecosNovos: [],
        pontoDoRepetido: null,
      });

    it('lista do último pedido mais recente para o mais antigo, com o _id desempatando, e só os depois da posição', async () => {
      await registrar(ANA, '13999990001', PRIMEIRO);
      const b = await registrar(ANA, '13999990002', SEGUNDO);
      const c = await registrar(ANA, '13999990003', SEGUNDO);

      const primeira = await repositorio.listarPagina(ANA, null, 2);
      const seguinte = await repositorio.listarPagina(
        ANA,
        { data: SEGUNDO, id: primeira[1].id },
        10,
      );

      expect(primeira.map((x) => x.id)).toEqual([b, c].sort().reverse());
      expect(seguinte.map((x) => x.whatsapp)).toEqual(['13999990001']);
      expect(primeira[0]).toEqual({
        id: primeira[0].id,
        nome: expect.stringContaining('Nome') as string,
        whatsapp: expect.stringMatching(/^1399999000/) as string,
        totalPedidos: 1,
        ultimoPedidoEm: SEGUNDO,
      });
    });

    it('não lista nem busca o cliente anonimizado (sem nome, WhatsApp e último pedido)', async () => {
      const [anonimo] = await modelo.create([
        {
          tenantId: ANA,
          nome: null,
          whatsapp: null,
          totalPedidos: 3,
          ultimoPedidoEm: null,
          anonimizadoEm: SEGUNDO,
        },
      ]);

      expect(await repositorio.listarPagina(ANA, null, 10)).toEqual([]);
      expect(await repositorio.buscar(ANA, anonimo.id)).toBeNull();
    });

    it('RNF14: cliente de outra loja não é listado nem buscado', async () => {
      const deAna = await registrar(ANA, '13999990001', PRIMEIRO);
      await registrar(BETO, '13999990002', SEGUNDO);

      expect(await repositorio.buscar(BETO, deAna)).toBeNull();
      expect(await repositorio.buscar(ANA, deAna)).toMatchObject({ id: deAna });
      expect(
        (await repositorio.listarPagina(ANA, null, 10)).map((x) => x.id),
      ).toEqual([deAna]);
    });
  });
});
