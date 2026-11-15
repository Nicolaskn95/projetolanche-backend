import { produtoSchema } from '../../../../../src/contratos';
import {
  conferirReferencias,
  emOrdemDoCardapio,
  novoProduto,
  pastaFoto,
  produtoNoPainel,
  produtoSalvo,
  type Produto,
} from '../../../../../src/modulos/cardapio/dominio/produto';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { gravacaoImagensEmMemoria } from '../../../../apoio/gravacao-imagens.memoria';

const LANCHES = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const BEBIDAS = 'aaaaaaaaaaaaaaaaaaaaaaa2';
const ADICIONAIS = 'bbbbbbbbbbbbbbbbbbbbbbb1';
const MOLHOS = 'bbbbbbbbbbbbbbbbbbbbbbb2';

const entrada = {
  categoriaId: LANCHES,
  nome: 'X-Burger',
  descricao: 'Pão, carne e queijo',
  preco: 2500,
  gruposOpcoesIds: [MOLHOS, ADICIONAIS],
};

function produto(
  id: string,
  categoriaId: string,
  ordem: number,
  extra: Partial<Produto> = {},
): Produto {
  return {
    ...entrada,
    id,
    categoriaId,
    ordem,
    esgotado: false,
    fotoChave: null,
    ...extra,
  };
}

describe('conferirReferencias (categoria e grupos do produto são da loja)', () => {
  const daLoja = {
    categorias: [LANCHES, BEBIDAS],
    grupos: [ADICIONAIS, MOLHOS],
  };

  it('aceita categoria e grupos da loja, e lista de grupos vazia', () => {
    expect(() =>
      conferirReferencias(entrada, daLoja.categorias, daLoja.grupos),
    ).not.toThrow();
    expect(() =>
      conferirReferencias(
        { categoriaId: BEBIDAS, gruposOpcoesIds: [] },
        daLoja.categorias,
        [],
      ),
    ).not.toThrow();
  });

  it('categoria que não é da loja: CATEGORIA_NAO_ENCONTRADA, antes de olhar os grupos', () => {
    expect(() =>
      conferirReferencias(
        { categoriaId: 'ffffffffffffffffffffffff', gruposOpcoesIds: ['x'] },
        daLoja.categorias,
        daLoja.grupos,
      ),
    ).toThrow(
      expect.objectContaining({
        codigo: 'CATEGORIA_NAO_ENCONTRADA',
      }) as Error,
    );
  });

  it('qualquer grupo que não é da loja: GRUPO_OPCOES_NAO_ENCONTRADO', () => {
    expect(() =>
      conferirReferencias(
        { categoriaId: LANCHES, gruposOpcoesIds: [ADICIONAIS, 'outro'] },
        daLoja.categorias,
        daLoja.grupos,
      ),
    ).toThrow(
      expect.objectContaining({
        codigo: 'GRUPO_OPCOES_NAO_ENCONTRADO',
        message: 'Grupo de opções não encontrado.',
      }) as Error,
    );
  });
});

describe('novoProduto', () => {
  it('entra disponível, no fim da categoria, com os grupos na ordem enviada', () => {
    expect(
      novoProduto(entrada, [
        produto('p1', LANCHES, 0),
        produto('p2', LANCHES, 4),
      ]),
    ).toEqual({ ...entrada, esgotado: false, fotoChave: null, ordem: 5 });
    expect(novoProduto(entrada, [])).toMatchObject({ ordem: 0 });
  });
});

describe('produtoSalvo (edição do produto)', () => {
  const atual = produto('p1', LANCHES, 3, { esgotado: true });

  it('na mesma categoria, mantém a ordem; não traz esgotado nem foto', () => {
    const salvo = produtoSalvo(atual, { ...entrada, nome: 'X-Salada' }, [
      atual,
      produto('p2', LANCHES, 7),
    ]);

    expect(salvo).toEqual({ ...entrada, nome: 'X-Salada', ordem: 3 });
  });

  it('ao mudar de categoria, vai para o fim da nova', () => {
    expect(
      produtoSalvo(atual, { ...entrada, categoriaId: BEBIDAS }, [
        produto('p3', BEBIDAS, 1),
      ]),
    ).toMatchObject({ categoriaId: BEBIDAS, ordem: 2 });
  });
});

describe('produtoNoPainel', () => {
  const { gravacao } = gravacaoImagensEmMemoria();

  it('devolve o produto no formato do contrato; sem foto, fotoUrl null', () => {
    const saida = produtoNoPainel(
      produto('aaaaaaaaaaaaaaaaaaaaaaa9', LANCHES, 0),
      gravacao,
    );

    expect(produtoSchema.parse(saida)).toEqual(saida);
    expect(saida).toMatchObject({ fotoUrl: null, esgotado: false });
  });

  it('com foto, devolve a URL pública da chave e não expõe a chave', () => {
    const saida = produtoNoPainel(
      produto('aaaaaaaaaaaaaaaaaaaaaaa9', LANCHES, 0, {
        fotoChave: 't/f.webp',
      }),
      gravacao,
    );

    expect(saida.fotoUrl).toBe(gravacao.urlPublica('t/f.webp'));
    expect(saida).not.toHaveProperty('fotoChave');
  });
});

describe('pastaFoto', () => {
  it('é <tenantId>/produtos/<produtoId> (seção 10)', () => {
    expect(pastaFoto(tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa'), 'p1')).toBe(
      'aaaaaaaaaaaaaaaaaaaaaaaa/produtos/p1',
    );
  });
});

describe('emOrdemDoCardapio', () => {
  it('ordena pela ordem da categoria e depois pela ordem do produto', () => {
    const b0 = produto('b0', BEBIDAS, 0);
    const l1 = produto('l1', LANCHES, 1);
    const l0 = produto('l0', LANCHES, 0);
    const b2 = produto('b2', BEBIDAS, 2);

    expect(
      emOrdemDoCardapio([b2, l1, b0, l0], [{ id: BEBIDAS }, { id: LANCHES }]),
    ).toEqual([b0, b2, l0, l1]);
  });
});
