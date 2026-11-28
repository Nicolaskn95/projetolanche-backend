import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import {
  REPOSITORIO_PLANOS,
  type RepositorioPlanos,
} from '../../../../../../src/modulos/assinaturas/aplicacao/portas/repositorio-planos.porta';
import { AssinaturasModule } from '../../../../../../src/modulos/assinaturas/assinaturas.module';
import {
  MODELO_PLANOS,
  type DocumentoPlano,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/planos.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const INEXISTENTE = 'ffffffffffffffffffffffff';
const BASICO = { nome: 'Básico', valorMensal: 4900 };

describe('RepositorioPlanosMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioPlanos;
  let modelo: Model<DocumentoPlano>;

  beforeAll(async () => {
    modulo = await compilarComBanco(AssinaturasModule);
    repositorio = modulo.get(REPOSITORIO_PLANOS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_PLANOS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_PLANOS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o plano ativo, sem tenantId, e o lê de volta com a data em ISO', async () => {
    const criado = await repositorio.inserir(BASICO);

    expect(criado).toEqual({
      id: criado.id,
      ...BASICO,
      ativo: true,
      criadoEm: expect.stringMatching(/Z$/) as string,
    });
    const gravado = await modelo.findById(criado.id).lean();
    expect(gravado).toMatchObject({ nome: 'Básico', valorMensal: 4900 });
    expect(gravado).not.toHaveProperty('tenantId');
  });

  it('obterPorId devolve o plano, e null para o que não existe', async () => {
    const criado = await repositorio.inserir(BASICO);

    expect(await repositorio.obterPorId(criado.id)).toEqual(criado);
    expect(await repositorio.obterPorId(INEXISTENTE)).toBeNull();
  });

  it('lista ativos e inativos na ordem de cadastro', async () => {
    const primeiro = await repositorio.inserir({
      nome: 'Zeta',
      valorMensal: 1,
    });
    const segundo = await repositorio.inserir({ nome: 'Alfa', valorMensal: 2 });
    const desativado = await repositorio.alterarAtivo(primeiro.id, false);

    expect(await repositorio.listar()).toEqual([desativado, segundo]);
  });

  it('atualizar troca nome e valor e mantém o ativo', async () => {
    const criado = await repositorio.inserir(BASICO);
    await repositorio.alterarAtivo(criado.id, false);

    const editado = await repositorio.atualizar(criado.id, {
      nome: 'Essencial',
      valorMensal: 5500,
    });

    expect(editado).toMatchObject({
      id: criado.id,
      nome: 'Essencial',
      valorMensal: 5500,
      ativo: false,
    });
  });

  it('plano inexistente: atualizar e alterar o ativo devolvem null', async () => {
    expect(await repositorio.atualizar(INEXISTENTE, BASICO)).toBeNull();
    expect(await repositorio.alterarAtivo(INEXISTENTE, true)).toBeNull();
  });

  it('tem o índice { ativo, criadoEm }', async () => {
    await modelo.init();
    const indices = await modelo.collection.indexes();

    expect(indices.map((i) => i.key)).toContainEqual({ ativo: 1, criadoEm: 1 });
  });
});
