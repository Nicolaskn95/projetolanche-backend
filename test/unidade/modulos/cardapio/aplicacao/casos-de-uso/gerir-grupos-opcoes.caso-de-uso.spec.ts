import {
  grupoOpcoesSchema,
  type CriarGrupoOpcoesEntrada,
} from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirGruposOpcoes } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/gerir-grupos-opcoes.caso-de-uso';
import { RepositorioGruposOpcoesMemoria } from '../../../../../apoio/repositorio-grupos-opcoes.memoria';
import { RepositorioProdutosMemoria } from '../../../../../apoio/repositorio-produtos.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';

const adicionais: CriarGrupoOpcoesEntrada = {
  nome: 'Adicionais',
  minimo: 0,
  maximo: 2,
  opcoes: [
    { nome: 'Bacon', precoAdicional: 400, esgotada: false },
    { nome: 'Cheddar', precoAdicional: 300, esgotada: true },
  ],
};

describe('GerirGruposOpcoes (grupos de opções do cardápio, RF08)', () => {
  let repositorio: RepositorioGruposOpcoesMemoria;
  let produtos: RepositorioProdutosMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let gerir: GerirGruposOpcoes;

  beforeEach(() => {
    repositorio = new RepositorioGruposOpcoesMemoria();
    produtos = new RepositorioProdutosMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    gerir = new GerirGruposOpcoes(repositorio, produtos, unidade);
  });

  /** Produto da loja usando os grupos indicados, gravado direto no repositório. */
  const produtoCom = (tenantId: typeof ANA, ...gruposOpcoesIds: string[]) =>
    produtos.inserir(tenantId, {
      categoriaId: INEXISTENTE,
      nome: 'X-Burger',
      descricao: '',
      preco: 2500,
      esgotado: false,
      ordem: 0,
      gruposOpcoesIds,
      fotoChave: null,
    });

  const naoEncontrado = { codigo: 'GRUPO_OPCOES_NAO_ENCONTRADO' };
  const gruposDe = (tenantId = BETO) => repositorio.listar(tenantId);

  describe('criar', () => {
    it('grava o grupo da loja com as opções na ordem enviada e o devolve no formato do contrato', async () => {
      const criado = await gerir.criar(ANA, adicionais);

      expect(grupoOpcoesSchema.parse(criado)).toEqual(criado);
      expect(criado).toEqual({
        id: criado.id,
        nome: 'Adicionais',
        minimo: 0,
        maximo: 2,
        opcoes: [
          { id: criado.opcoes[0].id, ...adicionais.opcoes[0] },
          { id: criado.opcoes[1].id, ...adicionais.opcoes[1] },
        ],
        quantidadeProdutos: 0,
      });
      expect(await gruposDe(ANA)).toHaveLength(1);
      expect(await gruposDe(BETO)).toEqual([]);
    });
  });

  describe('atualizar', () => {
    it('mantém e atualiza a opção com id, cria a sem id, exclui a que não veio e grava a ordem enviada', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const [bacon, cheddar] = criado.opcoes;

      const salvo = await gerir.atualizar(ANA, criado.id, {
        nome: 'Extras',
        minimo: 1,
        maximo: 2,
        opcoes: [
          { nome: 'Ovo', precoAdicional: 200, esgotada: false },
          {
            id: bacon.id,
            nome: 'Bacon crocante',
            precoAdicional: 500,
            esgotada: true,
          },
        ],
      });

      expect(grupoOpcoesSchema.parse(salvo)).toEqual(salvo);
      expect(salvo).toEqual({
        id: criado.id,
        nome: 'Extras',
        minimo: 1,
        maximo: 2,
        opcoes: [
          {
            id: salvo.opcoes[0].id,
            nome: 'Ovo',
            precoAdicional: 200,
            esgotada: false,
          },
          {
            id: bacon.id,
            nome: 'Bacon crocante',
            precoAdicional: 500,
            esgotada: true,
          },
        ],
        quantidadeProdutos: 0,
      });
      expect([bacon.id, cheddar.id]).not.toContain(salvo.opcoes[0].id);
      expect(await repositorio.buscar(ANA, criado.id)).toEqual({
        id: criado.id,
        nome: 'Extras',
        minimo: 1,
        maximo: 2,
        opcoes: salvo.opcoes,
      });
    });

    it('responde OPCAO_NAO_ENCONTRADA para id de opção de outro grupo, sem gravar nada', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const outro = await gerir.criar(ANA, { ...adicionais, nome: 'Molhos' });

      await expect(
        gerir.atualizar(ANA, criado.id, {
          ...adicionais,
          opcoes: [{ ...adicionais.opcoes[0], id: outro.opcoes[0].id }],
        }),
      ).rejects.toMatchObject({
        codigo: 'OPCAO_NAO_ENCONTRADA',
        message: 'Opção não encontrada.',
      });
      expect(await repositorio.buscar(ANA, criado.id)).toMatchObject({
        opcoes: criado.opcoes,
      });
    });

    it('responde VALIDACAO para id de opção repetido, sem gravar nada', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const [bacon] = criado.opcoes;

      await expect(
        gerir.atualizar(ANA, criado.id, {
          ...adicionais,
          opcoes: [bacon, bacon],
        }),
      ).rejects.toMatchObject({ codigo: 'VALIDACAO' });
      expect(await repositorio.buscar(ANA, criado.id)).toMatchObject({
        opcoes: criado.opcoes,
      });
    });

    it('responde GRUPO_OPCOES_NAO_ENCONTRADO para grupo inexistente ou de outra loja', async () => {
      const deBeto = await gerir.criar(BETO, adicionais);

      for (const id of [deBeto.id, INEXISTENTE]) {
        await expect(
          gerir.atualizar(ANA, id, { ...adicionais, nome: 'Invadido' }),
        ).rejects.toMatchObject({
          ...naoEncontrado,
          message: 'Grupo de opções não encontrado.',
        });
      }
      expect((await gruposDe(BETO))[0].nome).toBe('Adicionais');
    });
  });

  describe('quantidadeProdutos nas respostas de edição', () => {
    it('conta os produtos da loja que usam o grupo', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const outro = await gerir.criar(ANA, { ...adicionais, nome: 'Molhos' });
      await produtoCom(ANA, outro.id, criado.id);
      await produtoCom(ANA, criado.id);
      await produtoCom(ANA, outro.id);
      await produtoCom(BETO, criado.id);

      expect(
        await gerir.atualizar(ANA, criado.id, {
          ...adicionais,
          nome: 'Extras',
        }),
      ).toMatchObject({ quantidadeProdutos: 2 });
      expect(
        await gerir.definirOpcaoEsgotada(ANA, outro.id, outro.opcoes[0].id, {
          esgotada: true,
        }),
      ).toMatchObject({ quantidadeProdutos: 2 });
    });
  });

  describe('definirOpcaoEsgotada', () => {
    it('marca e desmarca só a opção indicada e devolve o grupo inteiro', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const [bacon, cheddar] = criado.opcoes;

      const esgotado = await gerir.definirOpcaoEsgotada(
        ANA,
        criado.id,
        bacon.id,
        {
          esgotada: true,
        },
      );
      expect(esgotado).toEqual({
        ...criado,
        opcoes: [{ ...bacon, esgotada: true }, cheddar],
      });

      expect(
        await gerir.definirOpcaoEsgotada(ANA, criado.id, cheddar.id, {
          esgotada: false,
        }),
      ).toEqual({
        ...criado,
        opcoes: [
          { ...bacon, esgotada: true },
          { ...cheddar, esgotada: false },
        ],
      });
    });

    it('responde GRUPO_OPCOES_NAO_ENCONTRADO para grupo inexistente ou de outra loja', async () => {
      const deBeto = await gerir.criar(BETO, adicionais);

      for (const id of [deBeto.id, INEXISTENTE]) {
        await expect(
          gerir.definirOpcaoEsgotada(ANA, id, deBeto.opcoes[0].id, {
            esgotada: true,
          }),
        ).rejects.toMatchObject(naoEncontrado);
      }
      expect((await gruposDe(BETO))[0].opcoes[0].esgotada).toBe(false);
    });

    it('responde OPCAO_NAO_ENCONTRADA para opção que não é do grupo', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const outro = await gerir.criar(ANA, { ...adicionais, nome: 'Molhos' });

      for (const opcaoId of [outro.opcoes[0].id, INEXISTENTE]) {
        await expect(
          gerir.definirOpcaoEsgotada(ANA, criado.id, opcaoId, {
            esgotada: true,
          }),
        ).rejects.toMatchObject({ codigo: 'OPCAO_NAO_ENCONTRADA' });
      }
      expect(
        (await repositorio.buscar(ANA, outro.id))?.opcoes[0].esgotada,
      ).toBe(false);
    });
  });

  describe('excluir', () => {
    it('exclui o grupo da loja', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const mantido = await gerir.criar(ANA, { ...adicionais, nome: 'Molhos' });

      await expect(gerir.excluir(ANA, criado.id)).resolves.toBeUndefined();

      expect((await gruposDe(ANA)).map(({ id }) => id)).toEqual([mantido.id]);
    });

    it('tira o grupo de gruposOpcoesIds de todos os produtos da loja, dentro da mesma unidade de trabalho', async () => {
      const criado = await gerir.criar(ANA, adicionais);
      const mantido = await gerir.criar(ANA, { ...adicionais, nome: 'Molhos' });
      const usandoOsDois = await produtoCom(ANA, mantido.id, criado.id);
      const usandoUm = await produtoCom(ANA, criado.id);
      const deBeto = await produtoCom(BETO, criado.id);
      const dentroDaUnidade: boolean[] = [];
      produtos.aoDesvincular = () => dentroDaUnidade.push(unidade.emAndamento);

      await gerir.excluir(ANA, criado.id);

      expect(await produtos.listar(ANA)).toEqual([
        { ...usandoOsDois, gruposOpcoesIds: [mantido.id] },
        { ...usandoUm, gruposOpcoesIds: [] },
      ]);
      expect(await produtos.listar(BETO)).toEqual([deBeto]);
      expect(dentroDaUnidade).toEqual([true]);
    });

    it('responde GRUPO_OPCOES_NAO_ENCONTRADO para grupo inexistente ou de outra loja', async () => {
      const deBeto = await gerir.criar(BETO, adicionais);

      const deAna = await produtoCom(ANA, deBeto.id);

      for (const id of [deBeto.id, INEXISTENTE]) {
        await expect(gerir.excluir(ANA, id)).rejects.toMatchObject(
          naoEncontrado,
        );
      }
      expect(await gruposDe(BETO)).toHaveLength(1);
      expect(await produtos.listar(ANA)).toEqual([deAna]);
    });
  });
});
