import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  ENTREGADORES_PARA_PEDIDO,
  type EntregadoresParaPedido,
} from '../../../../../../src/modulos/entregadores/aplicacao/portas/entregadores-para-pedido.porta';
import {
  REPOSITORIO_ENTREGADORES,
  type RepositorioEntregadores,
} from '../../../../../../src/modulos/entregadores/aplicacao/portas/repositorio-entregadores.porta';
import { EntregadoresModule } from '../../../../../../src/modulos/entregadores/entregadores.module';
import {
  MODELO_ENTREGADORES,
  type DocumentoEntregador,
} from '../../../../../../src/modulos/entregadores/infraestrutura/saida/entregadores.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';
const JOAO = { nome: 'João', whatsapp: '11987654321' };

describe('RepositorioEntregadoresMongodb e porta EntregadoresParaPedido (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioEntregadores;
  let porta: EntregadoresParaPedido;
  let modelo: Model<DocumentoEntregador>;

  beforeAll(async () => {
    modulo = await compilarComBanco(EntregadoresModule);
    repositorio = modulo.get(REPOSITORIO_ENTREGADORES, { strict: false });
    porta = modulo.get(ENTREGADORES_PARA_PEDIDO, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_ENTREGADORES), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_ENTREGADORES);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o entregador ativo com tenantId e datas e o lê de volta', async () => {
    const criado = await repositorio.inserir(ANA, JOAO);

    expect(criado).toEqual({ id: criado.id, ...JOAO, ativo: true });
    expect(criado.id).toMatch(/^[0-9a-f]{24}$/);
    const gravado = await modelo.findById(criado.id).lean();
    expect(gravado?.tenantId.toString()).toBe(ANA);
    expect(gravado?.criadoEm).toBeInstanceOf(Date);
  });

  it('lista só os da loja, ativos e inativos, na ordem de cadastro', async () => {
    const primeiro = await repositorio.inserir(ANA, { ...JOAO, nome: 'Zé' });
    await repositorio.inserir(BETO, JOAO);
    const segundo = await repositorio.inserir(ANA, { ...JOAO, nome: 'Ana' });
    const inativo = await repositorio.alterarAtivo(ANA, primeiro.id, false);

    expect(await repositorio.listar(ANA)).toEqual([inativo, segundo]);
  });

  it('alterarAtivo grava e devolve o entregador; repetir dá o mesmo resultado', async () => {
    const { id } = await repositorio.inserir(ANA, JOAO);

    const primeira = await repositorio.alterarAtivo(ANA, id, false);
    const repetida = await repositorio.alterarAtivo(ANA, id, false);

    expect(primeira).toEqual({ id, ...JOAO, ativo: false });
    expect(repetida).toEqual(primeira);
    expect((await modelo.findById(id).lean())?.ativo).toBe(false);
  });

  it('atualizar troca nome e whatsapp e mantém ativo; repetir dá o mesmo resultado', async () => {
    const { id } = await repositorio.inserir(ANA, JOAO);
    await repositorio.alterarAtivo(ANA, id, false);
    const novos = { nome: 'José', whatsapp: '1133334444' };

    const primeira = await repositorio.atualizar(ANA, id, novos);
    const repetida = await repositorio.atualizar(ANA, id, novos);

    expect(primeira).toEqual({ id, ...novos, ativo: false });
    expect(repetida).toEqual(primeira);
    expect(await repositorio.buscar(ANA, id)).toEqual(primeira);
  });

  it('atualizar não altera entregador de outra loja nem inexistente (RNF14)', async () => {
    const deAna = await repositorio.inserir(ANA, JOAO);

    expect(
      await repositorio.atualizar(BETO, deAna.id, { ...JOAO, nome: 'Invasor' }),
    ).toBeNull();
    expect(await repositorio.atualizar(ANA, INEXISTENTE, JOAO)).toBeNull();
    expect(await repositorio.buscar(ANA, deAna.id)).toEqual(deAna);
  });

  it('entregador de outra loja não é lido nem alterado (RNF14)', async () => {
    const deAna = await repositorio.inserir(ANA, JOAO);

    expect(await repositorio.buscar(BETO, deAna.id)).toBeNull();
    expect(await repositorio.alterarAtivo(BETO, deAna.id, false)).toBeNull();
    expect(await repositorio.listar(BETO)).toEqual([]);
    expect(await repositorio.buscar(ANA, deAna.id)).toEqual(deAna);
  });

  describe('porta EntregadoresParaPedido.obter', () => {
    it('ativo, inativo, de outra loja e inexistente', async () => {
      const { id } = await repositorio.inserir(ANA, JOAO);

      expect(await porta.obter(ANA, id)).toStrictEqual({ id, ...JOAO });
      expect(await porta.obter(BETO, id)).toBe('nao_encontrado');
      expect(await porta.obter(ANA, INEXISTENTE)).toBe('nao_encontrado');
      await repositorio.alterarAtivo(ANA, id, false);
      expect(await porta.obter(ANA, id)).toBe('inativo');
    });
  });
});
