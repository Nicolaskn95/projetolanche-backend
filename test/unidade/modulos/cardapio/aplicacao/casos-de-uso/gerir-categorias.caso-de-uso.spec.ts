import { categoriaSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirCategorias } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/gerir-categorias.caso-de-uso';
import { RepositorioCategoriasMemoria } from '../../../../../apoio/repositorio-categorias.memoria';
import { RepositorioProdutosMemoria } from '../../../../../apoio/repositorio-produtos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('GerirCategorias (categorias do cardápio, RF08)', () => {
  let repositorio: RepositorioCategoriasMemoria;
  let produtos: RepositorioProdutosMemoria;
  let gerir: GerirCategorias;

  beforeEach(() => {
    repositorio = new RepositorioCategoriasMemoria();
    produtos = new RepositorioProdutosMemoria();
    gerir = new GerirCategorias(repositorio, produtos);
  });

  const produtoEm = (tenantId: typeof ANA, categoriaId: string) =>
    produtos.inserir(tenantId, {
      categoriaId,
      nome: 'X-Burger',
      descricao: '',
      preco: 2500,
      esgotado: false,
      ordem: 0,
      gruposOpcoesIds: [],
      fotoChave: null,
    });

  const nomesEOrdens = async (tenantId = ANA) =>
    (await repositorio.listar(tenantId)).map(({ nome, ordem }) => [
      nome,
      ordem,
    ]);

  describe('criar', () => {
    it('cria a categoria ativa, no fim da lista da loja, no formato do contrato', async () => {
      const lanches = await gerir.criar(ANA, { nome: 'Lanches' });
      await gerir.criar(BETO, { nome: 'Pizzas' });
      const bebidas = await gerir.criar(ANA, { nome: 'Bebidas' });

      expect(categoriaSchema.parse(lanches)).toEqual(lanches);
      expect(lanches).toEqual({
        id: lanches.id,
        nome: 'Lanches',
        ordem: 0,
        ativa: true,
      });
      expect(bebidas).toMatchObject({ nome: 'Bebidas', ordem: 1, ativa: true });
      expect(await nomesEOrdens(BETO)).toEqual([['Pizzas', 0]]);
    });

    it('entra depois da maior ordem quando uma exclusão deixou lacuna', async () => {
      await gerir.criar(ANA, { nome: 'Lanches' });
      const porcoes = await gerir.criar(ANA, { nome: 'Porções' });
      await gerir.criar(ANA, { nome: 'Bebidas' });
      await gerir.excluir(ANA, porcoes.id);

      expect(await gerir.criar(ANA, { nome: 'Sobremesas' })).toMatchObject({
        ordem: 3,
      });
    });
  });

  describe('alterar', () => {
    it('troca o nome ou a situação e devolve a categoria inteira', async () => {
      const criada = await gerir.criar(ANA, { nome: 'Lanches' });

      expect(
        await gerir.alterar(ANA, criada.id, { nome: 'Hambúrgueres' }),
      ).toEqual({ ...criada, nome: 'Hambúrgueres' });
      expect(await gerir.alterar(ANA, criada.id, { ativa: false })).toEqual({
        ...criada,
        nome: 'Hambúrgueres',
        ativa: false,
      });
    });

    it('responde CATEGORIA_NAO_ENCONTRADA para categoria inexistente ou de outra loja', async () => {
      const deBeto = await gerir.criar(BETO, { nome: 'Pizzas' });

      await expect(
        gerir.alterar(ANA, deBeto.id, { nome: 'Invadida' }),
      ).rejects.toMatchObject({
        codigo: 'CATEGORIA_NAO_ENCONTRADA',
        message: 'Categoria não encontrada.',
      });
      await expect(
        gerir.alterar(ANA, 'ffffffffffffffffffffffff', { ativa: false }),
      ).rejects.toMatchObject({ codigo: 'CATEGORIA_NAO_ENCONTRADA' });
      expect(await nomesEOrdens(BETO)).toEqual([['Pizzas', 0]]);
    });
  });

  describe('excluir', () => {
    it('remove a categoria da loja', async () => {
      const lanches = await gerir.criar(ANA, { nome: 'Lanches' });
      await gerir.criar(ANA, { nome: 'Bebidas' });

      await expect(gerir.excluir(ANA, lanches.id)).resolves.toBeUndefined();
      expect(await nomesEOrdens()).toEqual([['Bebidas', 1]]);
    });

    it('responde CATEGORIA_COM_PRODUTOS quando a categoria tem produtos, sem excluí-la', async () => {
      const lanches = await gerir.criar(ANA, { nome: 'Lanches' });
      const bebidas = await gerir.criar(ANA, { nome: 'Bebidas' });
      await produtoEm(ANA, lanches.id);
      await produtoEm(BETO, bebidas.id);

      await expect(gerir.excluir(ANA, lanches.id)).rejects.toMatchObject({
        codigo: 'CATEGORIA_COM_PRODUTOS',
        message:
          'A categoria ainda tem produtos. Exclua os produtos ou mude-os de categoria antes.',
      });
      await gerir.excluir(ANA, bebidas.id);
      expect(await nomesEOrdens()).toEqual([['Lanches', 0]]);
    });

    it('responde CATEGORIA_NAO_ENCONTRADA para categoria de outra loja, sem excluí-la', async () => {
      const deBeto = await gerir.criar(BETO, { nome: 'Pizzas' });

      await expect(gerir.excluir(ANA, deBeto.id)).rejects.toMatchObject({
        codigo: 'CATEGORIA_NAO_ENCONTRADA',
      });
      expect(await nomesEOrdens(BETO)).toEqual([['Pizzas', 0]]);
    });
  });

  describe('ordenar', () => {
    it('com a lista exata, regrava a ordem de 0 em diante', async () => {
      const a = await gerir.criar(ANA, { nome: 'A' });
      const b = await gerir.criar(ANA, { nome: 'B' });
      const c = await gerir.criar(ANA, { nome: 'C' });

      await gerir.ordenar(ANA, { ids: [c.id, a.id, b.id] });

      expect(await nomesEOrdens()).toEqual([
        ['A', 1],
        ['B', 2],
        ['C', 0],
      ]);
    });

    it('responde ORDEM_INVALIDA com categoria de outra loja na lista, sem regravar nada', async () => {
      const a = await gerir.criar(ANA, { nome: 'A' });
      const deBeto = await gerir.criar(BETO, { nome: 'Pizzas' });

      await expect(
        gerir.ordenar(ANA, { ids: [deBeto.id, a.id] }),
      ).rejects.toMatchObject({ codigo: 'ORDEM_INVALIDA' });
      await expect(
        gerir.ordenar(ANA, { ids: [deBeto.id] }),
      ).rejects.toMatchObject({ codigo: 'ORDEM_INVALIDA' });
      expect(await nomesEOrdens()).toEqual([['A', 0]]);
      expect(await nomesEOrdens(BETO)).toEqual([['Pizzas', 0]]);
    });
  });
});
