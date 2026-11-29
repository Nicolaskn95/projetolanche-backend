import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { CardapioModule } from '../../../../../../src/modulos/cardapio/cardapio.module';
import {
  REPOSITORIO_GRUPOS_OPCOES,
  type RepositorioGruposOpcoes,
} from '../../../../../../src/modulos/cardapio/aplicacao/portas/repositorio-grupos-opcoes.porta';
import type { DadosGrupoOpcoes } from '../../../../../../src/modulos/cardapio/dominio/grupo-opcoes';
import {
  MODELO_GRUPOS_OPCOES,
  type DocumentoGrupoOpcoes,
} from '../../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';
const ID = /^[0-9a-f]{24}$/;

const dados = (nome: string): DadosGrupoOpcoes => ({
  nome,
  minimo: 0,
  maximo: 2,
  opcoes: [
    { nome: 'Bacon', precoAdicional: 400, esgotada: false },
    { nome: 'Cheddar', precoAdicional: 0, esgotada: true },
  ],
});

describe('RepositorioGruposOpcoesMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioGruposOpcoes;
  let modelo: Model<DocumentoGrupoOpcoes>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, CardapioModule);
    repositorio = modulo.get(REPOSITORIO_GRUPOS_OPCOES, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_GRUPOS_OPCOES), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_GRUPOS_OPCOES);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o grupo com tenantId, datas e um _id por opção, e o lê de volta', async () => {
    const criado = await repositorio.inserir(ANA, dados('Adicionais'));

    expect(criado.id).toMatch(ID);
    expect(criado).toEqual({
      id: criado.id,
      nome: 'Adicionais',
      minimo: 0,
      maximo: 2,
      opcoes: [
        { id: expect.stringMatching(ID) as string, ...dados('').opcoes[0] },
        { id: expect.stringMatching(ID) as string, ...dados('').opcoes[1] },
      ],
    });
    expect(criado.opcoes[0].id).not.toBe(criado.opcoes[1].id);
    expect(await repositorio.listar(ANA)).toEqual([criado]);
    expect(await repositorio.buscar(ANA, criado.id)).toEqual(criado);
    expect(await repositorio.buscar(ANA, INEXISTENTE)).toBeNull();
    const gravado = await modelo.findById(criado.id).lean();
    expect(gravado?.tenantId.toString()).toBe(ANA);
    expect(gravado?.criadoEm).toBeInstanceOf(Date);
    expect(gravado?.atualizadoEm).toBeInstanceOf(Date);
  });

  it('substitui dados e opções: mantém o _id da opção com id e dá _id novo à opção sem id', async () => {
    const criado = await repositorio.inserir(ANA, dados('Adicionais'));
    const [bacon] = criado.opcoes;

    const salvo = await repositorio.substituir(ANA, criado.id, {
      nome: 'Extras',
      minimo: 1,
      maximo: 1,
      opcoes: [
        { nome: 'Ovo', precoAdicional: 200, esgotada: false },
        { ...bacon, nome: 'Bacon crocante' },
      ],
    });

    expect(salvo).toEqual({
      id: criado.id,
      nome: 'Extras',
      minimo: 1,
      maximo: 1,
      opcoes: [
        {
          id: expect.stringMatching(ID) as string,
          nome: 'Ovo',
          precoAdicional: 200,
          esgotada: false,
        },
        { ...bacon, nome: 'Bacon crocante' },
      ],
    });
    expect(criado.opcoes.map(({ id }) => id)).not.toContain(
      salvo?.opcoes[0].id,
    );
    expect(await repositorio.buscar(ANA, criado.id)).toEqual(salvo);
    expect(
      await repositorio.substituir(ANA, INEXISTENTE, dados('X')),
    ).toBeNull();
  });

  it('marca a opção como esgotada sem tocar nas outras; null para grupo ou opção inexistente', async () => {
    const criado = await repositorio.inserir(ANA, dados('Adicionais'));
    const [bacon, cheddar] = criado.opcoes;

    expect(
      await repositorio.definirOpcaoEsgotada(ANA, criado.id, bacon.id, true),
    ).toEqual({ ...criado, opcoes: [{ ...bacon, esgotada: true }, cheddar] });
    expect(
      await repositorio.definirOpcaoEsgotada(ANA, criado.id, INEXISTENTE, true),
    ).toBeNull();
    expect(
      await repositorio.definirOpcaoEsgotada(ANA, INEXISTENTE, bacon.id, true),
    ).toBeNull();
  });

  it('exclui o grupo e o devolve; null se ele não existe', async () => {
    const criado = await repositorio.inserir(ANA, dados('Adicionais'));

    expect(await repositorio.excluir(ANA, criado.id)).toEqual(criado);
    expect(await repositorio.excluir(ANA, criado.id)).toBeNull();
    expect(await modelo.countDocuments()).toBe(0);
  });

  describe('isolamento (RNF14): o tenantId de uma loja nunca toca os grupos de outra', () => {
    it('não lista nem busca', async () => {
      const deAna = await repositorio.inserir(ANA, dados('Adicionais'));
      const deBeto = await repositorio.inserir(BETO, dados('Bordas'));

      expect(await repositorio.listar(ANA)).toEqual([deAna]);
      expect(await repositorio.buscar(ANA, deBeto.id)).toBeNull();
    });

    it('não substitui', async () => {
      const deBeto = await repositorio.inserir(BETO, dados('Bordas'));

      expect(
        await repositorio.substituir(ANA, deBeto.id, dados('Invadido')),
      ).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não esgota opção', async () => {
      const deBeto = await repositorio.inserir(BETO, dados('Bordas'));

      expect(
        await repositorio.definirOpcaoEsgotada(
          ANA,
          deBeto.id,
          deBeto.opcoes[0].id,
          true,
        ),
      ).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não exclui', async () => {
      const deBeto = await repositorio.inserir(BETO, dados('Bordas'));

      expect(await repositorio.excluir(ANA, deBeto.id)).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });
  });
});
