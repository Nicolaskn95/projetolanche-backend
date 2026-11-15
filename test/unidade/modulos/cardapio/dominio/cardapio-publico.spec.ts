import { categoriaPublicaSchema } from '../../../../../src/contratos';
import { categoriasPublicas } from '../../../../../src/modulos/cardapio/dominio/cardapio-publico';
import type { Categoria } from '../../../../../src/modulos/cardapio/dominio/categoria';
import type { GrupoOpcoes } from '../../../../../src/modulos/cardapio/dominio/grupo-opcoes';
import type { Produto } from '../../../../../src/modulos/cardapio/dominio/produto';
import {
  gravacaoImagensEmMemoria,
  URL_IMAGENS_TESTE,
} from '../../../../apoio/gravacao-imagens.memoria';

const id = (n: number) => n.toString(16).padStart(24, '0');

const categoria = (n: number, ordem: number, ativa = true): Categoria => ({
  id: id(n),
  nome: `Categoria ${n}`,
  ordem,
  ativa,
});

const produto = (
  n: number,
  categoriaId: string,
  ordem: number,
  extra: Partial<Produto> = {},
): Produto => ({
  id: id(100 + n),
  categoriaId,
  nome: `Produto ${n}`,
  descricao: `Descrição ${n}`,
  preco: 1000 + n,
  esgotado: false,
  ordem,
  gruposOpcoesIds: [],
  fotoChave: null,
  ...extra,
});

const molhos: GrupoOpcoes = {
  id: id(200),
  nome: 'Molhos',
  minimo: 1,
  maximo: 2,
  opcoes: [
    { id: id(201), nome: 'Barbecue', precoAdicional: 0, esgotada: false },
    { id: id(202), nome: 'Cheddar', precoAdicional: 300, esgotada: true },
  ],
};

const adicionais: GrupoOpcoes = {
  id: id(300),
  nome: 'Adicionais',
  minimo: 0,
  maximo: 3,
  opcoes: [
    { id: id(301), nome: 'Bacon', precoAdicional: 500, esgotada: false },
  ],
};

const { gravacao } = gravacaoImagensEmMemoria();

describe('categoriasPublicas (cardápio visto pelo cliente final, RF01 e RF02)', () => {
  it('traz as categorias ativas pela ordem do lojista, com os produtos de cada uma por ordem', () => {
    const lanches = categoria(1, 1);
    const bebidas = categoria(2, 0);
    const resultado = categoriasPublicas(
      [lanches, bebidas],
      [
        produto(1, lanches.id, 1),
        produto(2, bebidas.id, 0),
        produto(3, lanches.id, 0),
      ],
      [],
      gravacao,
    );

    expect(resultado.map(({ nome }) => nome)).toEqual([
      'Categoria 2',
      'Categoria 1',
    ]);
    expect(resultado[1].produtos.map(({ nome }) => nome)).toEqual([
      'Produto 3',
      'Produto 1',
    ]);
    expect(resultado.map((c) => categoriaPublicaSchema.parse(c))).toEqual(
      resultado,
    );
  });

  it('omite a categoria inativa com os seus produtos e a categoria sem produto', () => {
    const pausada = categoria(1, 0, false);
    const vazia = categoria(2, 1);
    const lanches = categoria(3, 2);

    const resultado = categoriasPublicas(
      [pausada, vazia, lanches],
      [produto(1, pausada.id, 0), produto(2, lanches.id, 0)],
      [],
      gravacao,
    );

    expect(resultado).toEqual([
      {
        id: lanches.id,
        nome: 'Categoria 3',
        produtos: [
          {
            id: id(102),
            nome: 'Produto 2',
            descricao: 'Descrição 2',
            fotoUrl: null,
            preco: 1002,
            esgotado: false,
            gruposOpcoes: [],
          },
        ],
      },
    ]);
  });

  it('marca o produto esgotado sem omiti-lo e monta a URL da foto pela chave', () => {
    const lanches = categoria(1, 0);

    const [{ produtos }] = categoriasPublicas(
      [lanches],
      [
        produto(1, lanches.id, 0, {
          esgotado: true,
          fotoChave: 'loja/produtos/p1/a.webp',
        }),
      ],
      [],
      gravacao,
    );

    expect(produtos[0]).toMatchObject({
      esgotado: true,
      fotoUrl: `${URL_IMAGENS_TESTE}/loja/produtos/p1/a.webp`,
    });
  });

  it('traz os grupos do produto na ordem dele, com as opções esgotadas marcadas', () => {
    const lanches = categoria(1, 0);

    const [{ produtos }] = categoriasPublicas(
      [lanches],
      [
        produto(1, lanches.id, 0, {
          gruposOpcoesIds: [adicionais.id, molhos.id],
        }),
        produto(2, lanches.id, 1),
      ],
      [molhos, adicionais],
      gravacao,
    );

    expect(produtos[0].gruposOpcoes).toEqual([adicionais, molhos]);
    expect(produtos[1].gruposOpcoes).toEqual([]);
  });

  it('ignora um grupo que o produto cita e a loja não tem', () => {
    const lanches = categoria(1, 0);

    const [{ produtos }] = categoriasPublicas(
      [lanches],
      [produto(1, lanches.id, 0, { gruposOpcoesIds: [id(999), molhos.id] })],
      [molhos],
      gravacao,
    );

    expect(produtos[0].gruposOpcoes).toEqual([molhos]);
  });
});
