import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoCardapioParaPedido } from '../../../../../src/modulos/cardapio/aplicacao/servico-cardapio-para-pedido';
import { RepositorioCategoriasMemoria } from '../../../../apoio/repositorio-categorias.memoria';
import { RepositorioGruposOpcoesMemoria } from '../../../../apoio/repositorio-grupos-opcoes.memoria';
import { RepositorioProdutosMemoria } from '../../../../apoio/repositorio-produtos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ServicoCardapioParaPedido (porta CardapioParaPedido)', () => {
  let produtos: RepositorioProdutosMemoria;
  let categorias: RepositorioCategoriasMemoria;
  let grupos: RepositorioGruposOpcoesMemoria;
  let servico: ServicoCardapioParaPedido;

  beforeEach(() => {
    produtos = new RepositorioProdutosMemoria();
    categorias = new RepositorioCategoriasMemoria();
    grupos = new RepositorioGruposOpcoesMemoria();
    servico = new ServicoCardapioParaPedido(produtos, categorias, grupos);
  });

  async function produtoCom(tenantId: typeof ANA, ativa: boolean) {
    const categoria = await categorias.inserir(tenantId, {
      nome: 'Lanches',
      ordem: 0,
      ativa,
    });
    const grupo = await grupos.inserir(tenantId, {
      nome: 'Adicionais',
      minimo: 0,
      maximo: 1,
      opcoes: [{ nome: 'Bacon', precoAdicional: 400, esgotada: false }],
    });
    const produto = await produtos.inserir(tenantId, {
      categoriaId: categoria.id,
      nome: 'X-Burger',
      descricao: '',
      preco: 2000,
      esgotado: false,
      ordem: 0,
      gruposOpcoesIds: [grupo.id],
      fotoChave: null,
    });
    return { produto, grupo };
  }

  it('devolve só os produtos pedidos da loja, com a categoria e os grupos dela', async () => {
    const { produto, grupo } = await produtoCom(ANA, false);
    const outro = await produtoCom(ANA, true);
    const daOutraLoja = await produtoCom(BETO, true);

    expect(
      await servico.obterProdutos(ANA, [produto.id, daOutraLoja.produto.id]),
    ).toEqual([
      {
        id: produto.id,
        nome: 'X-Burger',
        preco: 2000,
        esgotado: false,
        categoriaAtiva: false,
        grupos: [grupo],
      },
    ]);
    expect(await servico.obterProdutos(ANA, [outro.produto.id])).toEqual([
      expect.objectContaining({ categoriaAtiva: true, grupos: [outro.grupo] }),
    ]);
  });
});
