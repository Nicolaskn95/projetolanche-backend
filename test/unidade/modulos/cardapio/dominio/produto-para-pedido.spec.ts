import type { Categoria } from '../../../../../src/modulos/cardapio/dominio/categoria';
import type { GrupoOpcoes } from '../../../../../src/modulos/cardapio/dominio/grupo-opcoes';
import type { Produto } from '../../../../../src/modulos/cardapio/dominio/produto';
import { produtosParaPedido } from '../../../../../src/modulos/cardapio/dominio/produto-para-pedido';

const ativa: Categoria = { id: 'c1', nome: 'Lanches', ordem: 0, ativa: true };
const pausada: Categoria = { id: 'c2', nome: 'Doces', ordem: 1, ativa: false };

const grupo = (id: string): GrupoOpcoes => ({
  id,
  nome: `Grupo ${id}`,
  minimo: 0,
  maximo: 1,
  opcoes: [
    { id: `${id}-o1`, nome: 'Bacon', precoAdicional: 400, esgotada: false },
  ],
});

const produto = (id: string, campos: Partial<Produto> = {}): Produto => ({
  id,
  categoriaId: 'c1',
  nome: `Produto ${id}`,
  descricao: '',
  preco: 2000,
  esgotado: false,
  ordem: 0,
  gruposOpcoesIds: [],
  fotoChave: null,
  ...campos,
});

describe('produtosParaPedido (porta CardapioParaPedido)', () => {
  it('traz nome, preço, esgotado e os grupos na ordem de gruposOpcoesIds, não na lida', () => {
    const [convertido] = produtosParaPedido(
      [produto('p1', { esgotado: true, gruposOpcoesIds: ['g2', 'g1'] })],
      [ativa],
      [grupo('g1'), grupo('g2')],
    );
    expect(convertido).toEqual({
      id: 'p1',
      nome: 'Produto p1',
      preco: 2000,
      esgotado: true,
      categoriaAtiva: true,
      grupos: [grupo('g2'), grupo('g1')],
    });
  });

  it('marca a categoria pausada e a categoria que não veio como não ativas', () => {
    const convertidos = produtosParaPedido(
      [
        produto('p1'),
        produto('p2', { categoriaId: 'c2' }),
        produto('p3', { categoriaId: 'c9' }),
      ],
      [ativa, pausada],
      [],
    );
    expect(convertidos.map((p) => p.categoriaAtiva)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('deixa de fora o grupo que não veio (de outra loja ou excluído)', () => {
    const [convertido] = produtosParaPedido(
      [produto('p1', { gruposOpcoesIds: ['g1', 'g9'] })],
      [ativa],
      [grupo('g1')],
    );
    expect(convertido.grupos).toEqual([grupo('g1')]);
  });
});
