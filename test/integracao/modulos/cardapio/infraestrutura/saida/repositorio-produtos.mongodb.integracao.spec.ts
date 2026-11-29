import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { CardapioModule } from '../../../../../../src/modulos/cardapio/cardapio.module';
import {
  REPOSITORIO_PRODUTOS,
  type RepositorioProdutos,
} from '../../../../../../src/modulos/cardapio/aplicacao/portas/repositorio-produtos.porta';
import type { ProdutoNovo } from '../../../../../../src/modulos/cardapio/dominio/produto';
import {
  MODELO_PRODUTOS,
  type DocumentoProduto,
} from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';
const LANCHES = 'cccccccccccccccccccccc01';
const BEBIDAS = 'cccccccccccccccccccccc02';
const ADICIONAIS = 'dddddddddddddddddddddd01';
const MOLHOS = 'dddddddddddddddddddddd02';

describe('RepositorioProdutosMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioProdutos;
  let modelo: Model<DocumentoProduto>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, CardapioModule);
    repositorio = modulo.get(REPOSITORIO_PRODUTOS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_PRODUTOS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_PRODUTOS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  const novo = (extra: Partial<ProdutoNovo> = {}): ProdutoNovo => ({
    categoriaId: LANCHES,
    nome: 'X-Burger',
    descricao: '',
    preco: 2500,
    esgotado: false,
    ordem: 0,
    gruposOpcoesIds: [MOLHOS, ADICIONAIS],
    fotoChave: null,
    ...extra,
  });

  it('grava o produto com tenantId, referências como ObjectId, fotoChave nula e datas, e o lê de volta', async () => {
    const criado = await repositorio.inserir(ANA, novo());

    expect(criado.id).toMatch(/^[0-9a-f]{24}$/);
    expect(criado).toEqual({ id: criado.id, ...novo() });
    expect(await repositorio.buscar(ANA, criado.id)).toEqual(criado);
    expect(await repositorio.buscar(ANA, INEXISTENTE)).toBeNull();
    const gravado = await modelo.findById(criado.id).lean();
    expect(gravado?.tenantId).toBeInstanceOf(Types.ObjectId);
    expect(gravado?.tenantId.toHexString()).toBe(ANA);
    expect(gravado?.categoriaId).toBeInstanceOf(Types.ObjectId);
    expect(gravado?.categoriaId.toHexString()).toBe(LANCHES);
    expect(gravado?.gruposOpcoesIds.map((id) => id.toHexString())).toEqual([
      MOLHOS,
      ADICIONAIS,
    ]);
    expect(gravado?.gruposOpcoesIds[0]).toBeInstanceOf(Types.ObjectId);
    expect(gravado?.fotoChave).toBeNull();
    expect(gravado?.criadoEm).toBeInstanceOf(Date);
    expect(gravado?.atualizadoEm).toBeInstanceOf(Date);
  });

  it('lista os da loja e os de uma categoria', async () => {
    const burger = await repositorio.inserir(ANA, novo());
    const suco = await repositorio.inserir(ANA, novo({ categoriaId: BEBIDAS }));

    expect(await repositorio.listar(ANA)).toEqual([burger, suco]);
    expect(await repositorio.listarDaCategoria(ANA, BEBIDAS)).toEqual([suco]);
    expect(await repositorio.listarDaCategoria(ANA, INEXISTENTE)).toEqual([]);
  });

  it('altera e devolve o produto alterado; null se ele não existe', async () => {
    const criado = await repositorio.inserir(ANA, novo());

    expect(
      await repositorio.atualizar(ANA, criado.id, {
        nome: 'X-Tudo',
        gruposOpcoesIds: [ADICIONAIS],
        esgotado: true,
      }),
    ).toEqual({
      ...criado,
      nome: 'X-Tudo',
      gruposOpcoesIds: [ADICIONAIS],
      esgotado: true,
    });
    expect(
      await repositorio.atualizar(ANA, INEXISTENTE, { esgotado: true }),
    ).toBeNull();
  });

  it('substitui a chave da foto e devolve o produto como estava antes; null se ele não existe', async () => {
    const criado = await repositorio.inserir(ANA, novo());

    expect(
      await repositorio.substituirFoto(ANA, criado.id, 'a/foto-1.webp'),
    ).toEqual(criado);
    expect(await repositorio.substituirFoto(ANA, criado.id, null)).toEqual({
      ...criado,
      fotoChave: 'a/foto-1.webp',
    });
    expect(await repositorio.buscar(ANA, criado.id)).toEqual(criado);
    expect(
      await repositorio.substituirFoto(ANA, INEXISTENTE, 'a/foto-2.webp'),
    ).toBeNull();
  });

  it('exclui o produto e o devolve; null se ele não existe', async () => {
    const criado = await repositorio.inserir(ANA, novo());

    expect(await repositorio.excluir(ANA, criado.id)).toEqual(criado);
    expect(await repositorio.excluir(ANA, criado.id)).toBeNull();
    expect(await modelo.countDocuments()).toBe(0);
  });

  it('regrava a ordem dos produtos indicados', async () => {
    const a = await repositorio.inserir(ANA, novo({ ordem: 0 }));
    const b = await repositorio.inserir(ANA, novo({ ordem: 1 }));

    await repositorio.regravarOrdem(ANA, [
      { id: b.id, ordem: 0 },
      { id: a.id, ordem: 1 },
    ]);

    const lidos = await repositorio.listar(ANA);
    expect(lidos).toHaveLength(2);
    expect(lidos).toEqual(
      expect.arrayContaining([
        { ...a, ordem: 1 },
        { ...b, ordem: 0 },
      ]),
    );
  });

  it('desvincula o grupo de todos os produtos da loja, mantendo a ordem dos outros', async () => {
    const osDois = await repositorio.inserir(ANA, novo());
    const soAdicionais = await repositorio.inserir(
      ANA,
      novo({ gruposOpcoesIds: [ADICIONAIS] }),
    );
    const semGrupo = await repositorio.inserir(
      ANA,
      novo({ gruposOpcoesIds: [] }),
    );

    await repositorio.desvincularGrupo(ANA, ADICIONAIS);

    const lidos = await repositorio.listar(ANA);
    expect(lidos).toHaveLength(3);
    expect(lidos).toEqual(
      expect.arrayContaining([
        { ...osDois, gruposOpcoesIds: [MOLHOS] },
        { ...soAdicionais, gruposOpcoesIds: [] },
        semGrupo,
      ]),
    );
  });

  describe('isolamento (RNF14): o tenantId de uma loja nunca toca os produtos de outra', () => {
    it('não lista nem busca', async () => {
      const deAna = await repositorio.inserir(ANA, novo());
      const deBeto = await repositorio.inserir(BETO, novo());

      expect(await repositorio.listar(ANA)).toEqual([deAna]);
      expect(await repositorio.listarDaCategoria(ANA, LANCHES)).toEqual([
        deAna,
      ]);
      expect(await repositorio.buscar(ANA, deBeto.id)).toBeNull();
    });

    it('não altera', async () => {
      const deBeto = await repositorio.inserir(BETO, novo());

      expect(
        await repositorio.atualizar(ANA, deBeto.id, { nome: 'Invadido' }),
      ).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não troca a foto', async () => {
      const deBeto = await repositorio.inserir(BETO, novo());

      expect(
        await repositorio.substituirFoto(ANA, deBeto.id, 'invadida.webp'),
      ).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não exclui', async () => {
      const deBeto = await repositorio.inserir(BETO, novo());

      expect(await repositorio.excluir(ANA, deBeto.id)).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não reordena', async () => {
      const deBeto = await repositorio.inserir(BETO, novo({ ordem: 3 }));

      await repositorio.regravarOrdem(ANA, [{ id: deBeto.id, ordem: 0 }]);

      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não desvincula grupo', async () => {
      const deBeto = await repositorio.inserir(BETO, novo());

      await repositorio.desvincularGrupo(ANA, ADICIONAIS);

      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });
  });
});
