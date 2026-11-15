import {
  produtoSchema,
  type SalvarProdutoEntrada,
} from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirProdutos } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/gerir-produtos.caso-de-uso';
import { gravacaoImagensEmMemoria } from '../../../../../apoio/gravacao-imagens.memoria';
import { RepositorioCategoriasMemoria } from '../../../../../apoio/repositorio-categorias.memoria';
import { RepositorioGruposOpcoesMemoria } from '../../../../../apoio/repositorio-grupos-opcoes.memoria';
import { RepositorioProdutosMemoria } from '../../../../../apoio/repositorio-produtos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';

const naoEncontrado = { codigo: 'PRODUTO_NAO_ENCONTRADO' };
const categoriaNaoEncontrada = { codigo: 'CATEGORIA_NAO_ENCONTRADA' };
const grupoNaoEncontrado = { codigo: 'GRUPO_OPCOES_NAO_ENCONTRADO' };

describe('GerirProdutos (produtos do cardápio, RF08)', () => {
  let produtos: RepositorioProdutosMemoria;
  let categorias: RepositorioCategoriasMemoria;
  let grupos: RepositorioGruposOpcoesMemoria;
  let imagens: ReturnType<typeof gravacaoImagensEmMemoria>;
  let gerir: GerirProdutos;
  let lanches: string;
  let bebidas: string;
  let adicionais: string;
  let molhos: string;
  let pizzasDeBeto: string;
  let bordasDeBeto: string;

  const categoria = async (tenantId: typeof ANA, nome: string) =>
    (await categorias.inserir(tenantId, { nome, ordem: 0, ativa: true })).id;
  const grupo = async (tenantId: typeof ANA, nome: string) =>
    (
      await grupos.inserir(tenantId, {
        nome,
        minimo: 0,
        maximo: 1,
        opcoes: [{ nome: 'Única', precoAdicional: 0, esgotada: false }],
      })
    ).id;

  const entrada = (extra: Partial<SalvarProdutoEntrada> = {}) => ({
    categoriaId: lanches,
    nome: 'X-Burger',
    descricao: '',
    preco: 2500,
    gruposOpcoesIds: [molhos, adicionais],
    ...extra,
  });

  const daLoja = (tenantId = ANA) => produtos.listar(tenantId);

  beforeEach(async () => {
    produtos = new RepositorioProdutosMemoria();
    categorias = new RepositorioCategoriasMemoria();
    grupos = new RepositorioGruposOpcoesMemoria();
    imagens = gravacaoImagensEmMemoria();
    gerir = new GerirProdutos(produtos, categorias, grupos, imagens.gravacao);
    lanches = await categoria(ANA, 'Lanches');
    bebidas = await categoria(ANA, 'Bebidas');
    adicionais = await grupo(ANA, 'Adicionais');
    molhos = await grupo(ANA, 'Molhos');
    pizzasDeBeto = await categoria(BETO, 'Pizzas');
    bordasDeBeto = await grupo(BETO, 'Bordas');
  });

  describe('criar', () => {
    it('cria disponível, sem foto, no fim da categoria, com os grupos na ordem enviada', async () => {
      const primeiro = await gerir.criar(ANA, entrada());
      await gerir.criar(ANA, entrada({ categoriaId: bebidas }));
      const segundo = await gerir.criar(ANA, entrada({ nome: 'X-Salada' }));

      expect(produtoSchema.parse(primeiro)).toEqual(primeiro);
      expect(primeiro).toEqual({
        id: primeiro.id,
        ...entrada(),
        fotoUrl: null,
        esgotado: false,
        ordem: 0,
      });
      expect(segundo).toMatchObject({ nome: 'X-Salada', ordem: 1 });
      expect(await daLoja()).toHaveLength(3);
    });

    it('categoria de outra loja ou inexistente: CATEGORIA_NAO_ENCONTRADA, sem gravar', async () => {
      for (const categoriaId of [pizzasDeBeto, INEXISTENTE]) {
        await expect(
          gerir.criar(ANA, entrada({ categoriaId })),
        ).rejects.toMatchObject(categoriaNaoEncontrada);
      }
      expect(await daLoja()).toEqual([]);
      expect(imagens.armazenamento.removidas).toEqual([]);
    });

    it('remove a foto do produto excluído do armazenamento', async () => {
      const criado = await gerir.criar(ANA, entrada());
      await imagens.armazenamento.gravar('foto.webp', Buffer.from('x'));
      await imagens.armazenamento.gravar('outra.webp', Buffer.from('x'));
      await produtos.substituirFoto(ANA, criado.id, 'foto.webp');

      await gerir.excluir(ANA, criado.id);

      expect([...imagens.armazenamento.arquivos.keys()]).toEqual([
        'outra.webp',
      ]);
    });

    it('grupo de outra loja ou inexistente: GRUPO_OPCOES_NAO_ENCONTRADO, sem gravar', async () => {
      for (const id of [bordasDeBeto, INEXISTENTE]) {
        await expect(
          gerir.criar(ANA, entrada({ gruposOpcoesIds: [adicionais, id] })),
        ).rejects.toMatchObject(grupoNaoEncontrado);
      }
      expect(await daLoja()).toEqual([]);
    });
  });

  describe('atualizar', () => {
    it('substitui os dados, mantém a posição e esgotado, e troca a lista de grupos na ordem enviada', async () => {
      const criado = await gerir.criar(ANA, entrada());
      await gerir.criar(ANA, entrada());
      await gerir.definirEsgotado(ANA, criado.id, { esgotado: true });

      const salvo = await gerir.atualizar(
        ANA,
        criado.id,
        entrada({
          nome: 'X-Tudo',
          descricao: 'Completo',
          preco: 3200,
          gruposOpcoesIds: [adicionais],
        }),
      );

      expect(produtoSchema.parse(salvo)).toEqual(salvo);
      expect(salvo).toEqual({
        ...criado,
        nome: 'X-Tudo',
        descricao: 'Completo',
        preco: 3200,
        gruposOpcoesIds: [adicionais],
        esgotado: true,
      });
    });

    it('ao mudar de categoria, vai para o fim da nova', async () => {
      await gerir.criar(ANA, entrada({ categoriaId: bebidas }));
      const criado = await gerir.criar(ANA, entrada());

      expect(
        await gerir.atualizar(
          ANA,
          criado.id,
          entrada({ categoriaId: bebidas }),
        ),
      ).toMatchObject({ categoriaId: bebidas, ordem: 1 });
    });

    it('produto de outra loja ou inexistente: PRODUTO_NAO_ENCONTRADO, sem alterar', async () => {
      const deBeto = await gerir.criar(
        BETO,
        entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [] }),
      );

      for (const id of [deBeto.id, INEXISTENTE]) {
        await expect(gerir.atualizar(ANA, id, entrada())).rejects.toMatchObject(
          naoEncontrado,
        );
      }
      expect((await daLoja(BETO))[0]).toMatchObject({ nome: 'X-Burger' });
    });

    it('categoria ou grupo que não são da loja: o erro correspondente, sem alterar', async () => {
      const criado = await gerir.criar(ANA, entrada());

      await expect(
        gerir.atualizar(ANA, criado.id, entrada({ categoriaId: pizzasDeBeto })),
      ).rejects.toMatchObject(categoriaNaoEncontrada);
      await expect(
        gerir.atualizar(
          ANA,
          criado.id,
          entrada({ gruposOpcoesIds: [bordasDeBeto] }),
        ),
      ).rejects.toMatchObject(grupoNaoEncontrado);
      expect(await daLoja()).toEqual([
        expect.objectContaining({
          categoriaId: lanches,
          gruposOpcoesIds: [molhos, adicionais],
        }),
      ]);
    });

    it('produto excluído entre a leitura e a gravação: PRODUTO_NAO_ENCONTRADO', async () => {
      const criado = await gerir.criar(ANA, entrada());
      produtos.atualizar = () => Promise.resolve(null);

      await expect(
        gerir.atualizar(ANA, criado.id, entrada()),
      ).rejects.toMatchObject(naoEncontrado);
    });
  });

  describe('definirEsgotado', () => {
    it('marca e desmarca e devolve o produto inteiro', async () => {
      const criado = await gerir.criar(ANA, entrada());

      expect(
        await gerir.definirEsgotado(ANA, criado.id, { esgotado: true }),
      ).toEqual({ ...criado, esgotado: true });
      expect(
        await gerir.definirEsgotado(ANA, criado.id, { esgotado: false }),
      ).toEqual(criado);
    });

    it('produto de outra loja: PRODUTO_NAO_ENCONTRADO, sem alterar', async () => {
      const deBeto = await gerir.criar(
        BETO,
        entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [] }),
      );

      await expect(
        gerir.definirEsgotado(ANA, deBeto.id, { esgotado: true }),
      ).rejects.toMatchObject(naoEncontrado);
      expect((await daLoja(BETO))[0]).toMatchObject({ esgotado: false });
    });
  });

  describe('excluir', () => {
    it('exclui o produto da loja', async () => {
      const criado = await gerir.criar(ANA, entrada());

      await expect(gerir.excluir(ANA, criado.id)).resolves.toBeUndefined();
      expect(await daLoja()).toEqual([]);
    });

    it('produto de outra loja: PRODUTO_NAO_ENCONTRADO, sem excluir', async () => {
      const deBeto = await gerir.criar(
        BETO,
        entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [] }),
      );

      await expect(gerir.excluir(ANA, deBeto.id)).rejects.toMatchObject(
        naoEncontrado,
      );
      expect(await daLoja(BETO)).toHaveLength(1);
    });
  });

  describe('ordenar (dentro da categoria)', () => {
    const ordens = async () =>
      (await daLoja()).map(({ nome, ordem }) => [nome, ordem]);

    it('com a lista exata da categoria, regrava a ordem de 0 em diante', async () => {
      const a = await gerir.criar(ANA, entrada({ nome: 'A' }));
      const b = await gerir.criar(ANA, entrada({ nome: 'B' }));
      await gerir.criar(ANA, entrada({ nome: 'Suco', categoriaId: bebidas }));

      await gerir.ordenar(ANA, lanches, { ids: [b.id, a.id] });

      expect(await ordens()).toEqual([
        ['A', 1],
        ['B', 0],
        ['Suco', 0],
      ]);
    });

    it('com produto faltando, de outra categoria ou de outra loja: ORDEM_INVALIDA, sem regravar', async () => {
      const a = await gerir.criar(ANA, entrada({ nome: 'A' }));
      const b = await gerir.criar(ANA, entrada({ nome: 'B' }));
      const suco = await gerir.criar(
        ANA,
        entrada({ nome: 'Suco', categoriaId: bebidas }),
      );
      const deBeto = await gerir.criar(
        BETO,
        entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [] }),
      );

      for (const ids of [[b.id], [b.id, a.id, suco.id], [b.id, deBeto.id]]) {
        await expect(
          gerir.ordenar(ANA, lanches, { ids }),
        ).rejects.toMatchObject({ codigo: 'ORDEM_INVALIDA' });
      }
      expect(await ordens()).toEqual([
        ['A', 0],
        ['B', 1],
        ['Suco', 0],
      ]);
    });

    it('categoria de outra loja ou inexistente: CATEGORIA_NAO_ENCONTRADA', async () => {
      const deBeto = await gerir.criar(
        BETO,
        entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [] }),
      );

      for (const categoriaId of [pizzasDeBeto, INEXISTENTE]) {
        await expect(
          gerir.ordenar(ANA, categoriaId, { ids: [deBeto.id] }),
        ).rejects.toMatchObject(categoriaNaoEncontrada);
      }
    });
  });
});
