import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_USOS_CUPOM,
  UsoDoClienteJaReservado,
  type RepositorioUsosCupom,
  type UsoCupom,
} from '../../../../../../src/modulos/cupons/aplicacao/portas/repositorio-usos-cupom.porta';
import { CuponsModule } from '../../../../../../src/modulos/cupons/cupons.module';
import {
  MODELO_USOS_CUPOM,
  type DocumentoUsoCupom,
} from '../../../../../../src/modulos/cupons/infraestrutura/saida/usos-cupom.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CUPOM = 'cccccccccccccccccccccccc';
const OUTRO_CUPOM = 'dddddddddddddddddddddddd';
const CARLA = '13999990000';
const USO: UsoCupom = {
  cupomId: CUPOM,
  pedidoId: '111111111111111111111111',
  clienteWhatsapp: CARLA,
  umUsoPorCliente: true,
};
const pedido = (n: number) => String(n).repeat(24);

describe('RepositorioUsosCupomMongodb (MongoDB de teste, seção 4.15)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioUsosCupom;
  let modelo: Model<DocumentoUsoCupom>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CuponsModule);
    repositorio = modulo.get(REPOSITORIO_USOS_CUPOM, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_USOS_CUPOM), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_USOS_CUPOM);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o uso com os identificadores como ObjectId e o acha pelo WhatsApp', async () => {
    await repositorio.inserir(ANA, USO);

    const [gravado] = await modelo.find({}, { _id: 0 }).lean();
    expect(gravado.cupomId.toHexString()).toBe(CUPOM);
    expect(gravado.pedidoId.toHexString()).toBe(USO.pedidoId);
    expect(gravado).toMatchObject({
      clienteWhatsapp: CARLA,
      umUsoPorCliente: true,
    });
    expect(await repositorio.clienteJaUsou(ANA, CUPOM, CARLA)).toBe(true);
    expect(await repositorio.clienteJaUsou(ANA, CUPOM, '13988887777')).toBe(
      false,
    );
    expect(await repositorio.clienteJaUsou(ANA, OUTRO_CUPOM, CARLA)).toBe(
      false,
    );
  });

  it('o índice parcial barra o segundo uso do cliente só nos usos de um uso por cliente', async () => {
    await repositorio.inserir(ANA, USO);

    await expect(
      repositorio.inserir(ANA, { ...USO, pedidoId: pedido(2) }),
    ).rejects.toBeInstanceOf(UsoDoClienteJaReservado);
    const livre = { ...USO, cupomId: OUTRO_CUPOM, umUsoPorCliente: false };
    await repositorio.inserir(ANA, { ...livre, pedidoId: pedido(3) });
    await repositorio.inserir(ANA, { ...livre, pedidoId: pedido(4) });
    expect(await modelo.countDocuments()).toBe(3);
  });

  it('o uso de antes da opção ligada conta em clienteJaUsou (seção 4.15)', async () => {
    await repositorio.inserir(ANA, { ...USO, umUsoPorCliente: false });

    expect(await repositorio.clienteJaUsou(ANA, CUPOM, CARLA)).toBe(true);
  });

  it('o mesmo pedido não grava dois usos (índice único por pedido)', async () => {
    await repositorio.inserir(ANA, { ...USO, umUsoPorCliente: false });

    await expect(
      repositorio.inserir(ANA, {
        ...USO,
        cupomId: OUTRO_CUPOM,
        umUsoPorCliente: false,
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('removerDoPedido diz se removeu um; removerDoCupom remove todos os do cupom', async () => {
    await repositorio.inserir(ANA, { ...USO, umUsoPorCliente: false });
    await repositorio.inserir(ANA, {
      ...USO,
      umUsoPorCliente: false,
      pedidoId: pedido(2),
    });
    await repositorio.inserir(ANA, {
      ...USO,
      cupomId: OUTRO_CUPOM,
      pedidoId: pedido(3),
    });

    expect(await repositorio.removerDoPedido(ANA, USO.pedidoId)).toBe(true);
    expect(await repositorio.removerDoPedido(ANA, USO.pedidoId)).toBe(false);
    await repositorio.removerDoCupom(ANA, CUPOM);

    expect(
      (await modelo.find().lean()).map((u) => u.pedidoId.toHexString()),
    ).toEqual([pedido(3)]);
  });

  it('RNF14: uso de uma loja não é lido nem removido com o tenantId de outra, e o índice não mistura lojas', async () => {
    await repositorio.inserir(ANA, USO);

    await repositorio.inserir(BETO, { ...USO, pedidoId: pedido(2) });
    expect(await repositorio.clienteJaUsou(BETO, CUPOM, CARLA)).toBe(true);
    await modelo.deleteMany({ tenantId: BETO });
    expect(await repositorio.clienteJaUsou(BETO, CUPOM, CARLA)).toBe(false);
    expect(await repositorio.removerDoPedido(BETO, USO.pedidoId)).toBe(false);
    await repositorio.removerDoCupom(BETO, CUPOM);

    expect(await modelo.countDocuments({ tenantId: ANA })).toBe(1);
  });
});
