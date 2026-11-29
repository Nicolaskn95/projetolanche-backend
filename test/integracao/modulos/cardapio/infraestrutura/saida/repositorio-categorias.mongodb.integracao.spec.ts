import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { CardapioModule } from '../../../../../../src/modulos/cardapio/cardapio.module';
import {
  REPOSITORIO_CATEGORIAS,
  type RepositorioCategorias,
} from '../../../../../../src/modulos/cardapio/aplicacao/portas/repositorio-categorias.porta';
import {
  MODELO_CATEGORIAS,
  type DocumentoCategoria,
} from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';

describe('RepositorioCategoriasMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioCategorias;
  let modelo: Model<DocumentoCategoria>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, CardapioModule);
    repositorio = modulo.get(REPOSITORIO_CATEGORIAS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_CATEGORIAS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_CATEGORIAS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  const nova = (nome: string, ordem: number) => ({ nome, ordem, ativa: true });

  it('grava a categoria com tenantId e datas e a lê de volta', async () => {
    const criada = await repositorio.inserir(ANA, nova('Lanches', 0));

    expect(criada.id).toMatch(/^[0-9a-f]{24}$/);
    expect(criada).toEqual({
      id: criada.id,
      nome: 'Lanches',
      ordem: 0,
      ativa: true,
    });
    expect(await repositorio.listar(ANA)).toEqual([criada]);
    const gravada = await modelo.findById(criada.id).lean();
    expect(gravada?.tenantId.toString()).toBe(ANA);
    expect(gravada?.criadoEm).toBeInstanceOf(Date);
    expect(gravada?.atualizadoEm).toBeInstanceOf(Date);
  });

  it('altera nome e situação e devolve a categoria alterada', async () => {
    const criada = await repositorio.inserir(ANA, nova('Lanches', 0));

    expect(
      await repositorio.atualizar(ANA, criada.id, {
        nome: 'Hambúrgueres',
        ativa: false,
      }),
    ).toEqual({ ...criada, nome: 'Hambúrgueres', ativa: false });
    expect(
      await repositorio.atualizar(ANA, INEXISTENTE, { ativa: false }),
    ).toBeNull();
  });

  it('exclui a categoria e a devolve; null se ela não existe', async () => {
    const criada = await repositorio.inserir(ANA, nova('Lanches', 0));

    expect(await repositorio.excluir(ANA, criada.id)).toEqual(criada);
    expect(await repositorio.excluir(ANA, criada.id)).toBeNull();
    expect(await modelo.countDocuments()).toBe(0);
  });

  it('regrava a ordem das categorias indicadas', async () => {
    const a = await repositorio.inserir(ANA, nova('A', 0));
    const b = await repositorio.inserir(ANA, nova('B', 1));

    await repositorio.regravarOrdem(ANA, [
      { id: b.id, ordem: 0 },
      { id: a.id, ordem: 1 },
    ]);

    expect(await repositorio.listar(ANA)).toEqual(
      expect.arrayContaining([
        { ...a, ordem: 1 },
        { ...b, ordem: 0 },
      ]),
    );
  });

  describe('isolamento (RNF14): o tenantId de uma loja nunca toca as categorias de outra', () => {
    it('não lista', async () => {
      const deAna = await repositorio.inserir(ANA, nova('Lanches', 0));
      await repositorio.inserir(BETO, nova('Pizzas', 0));

      expect(await repositorio.listar(ANA)).toEqual([deAna]);
    });

    it('não altera: devolve null e deixa a categoria como estava', async () => {
      const deBeto = await repositorio.inserir(BETO, nova('Pizzas', 0));

      expect(
        await repositorio.atualizar(ANA, deBeto.id, { nome: 'Invadida' }),
      ).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não exclui', async () => {
      const deBeto = await repositorio.inserir(BETO, nova('Pizzas', 0));

      expect(await repositorio.excluir(ANA, deBeto.id)).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não reordena', async () => {
      const deBeto = await repositorio.inserir(BETO, nova('Pizzas', 3));

      await repositorio.regravarOrdem(ANA, [{ id: deBeto.id, ordem: 0 }]);

      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });
  });
});
