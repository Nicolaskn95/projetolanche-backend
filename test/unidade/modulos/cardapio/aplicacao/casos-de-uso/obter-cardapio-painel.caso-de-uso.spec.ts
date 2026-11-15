import { cardapioPainelSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ObterCardapioPainel } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';
import {
  gravacaoImagensEmMemoria,
  URL_IMAGENS_TESTE,
} from '../../../../../apoio/gravacao-imagens.memoria';
import { RepositorioCategoriasMemoria } from '../../../../../apoio/repositorio-categorias.memoria';
import { RepositorioGruposOpcoesMemoria } from '../../../../../apoio/repositorio-grupos-opcoes.memoria';
import { RepositorioProdutosMemoria } from '../../../../../apoio/repositorio-produtos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ObterCardapioPainel (tela de gestão do cardápio, RF08)', () => {
  let repositorio: RepositorioCategoriasMemoria;
  let grupos: RepositorioGruposOpcoesMemoria;
  let produtos: RepositorioProdutosMemoria;
  let cardapioDe: (
    tenantId: typeof ANA,
  ) => ReturnType<ObterCardapioPainel['obter']>;

  beforeEach(() => {
    repositorio = new RepositorioCategoriasMemoria();
    grupos = new RepositorioGruposOpcoesMemoria();
    produtos = new RepositorioProdutosMemoria();
    const obter = new ObterCardapioPainel(
      repositorio,
      grupos,
      produtos,
      gravacaoImagensEmMemoria().gravacao,
    );
    cardapioDe = (tenantId) => obter.obter(tenantId);
  });

  it('devolve as categorias da loja, ativas e inativas, por ordem', async () => {
    await repositorio.inserir(ANA, { nome: 'Bebidas', ordem: 2, ativa: true });
    const lanches = await repositorio.inserir(ANA, {
      nome: 'Lanches',
      ordem: 0,
      ativa: false,
    });
    await repositorio.inserir(BETO, { nome: 'Pizzas', ordem: 1, ativa: true });
    const porcoes = await repositorio.inserir(ANA, {
      nome: 'Porções',
      ordem: 1,
      ativa: true,
    });

    const cardapio = await cardapioDe(ANA);

    expect(cardapioPainelSchema.parse(cardapio)).toEqual(cardapio);
    expect(cardapio.categorias.map(({ nome }) => nome)).toEqual([
      'Lanches',
      'Porções',
      'Bebidas',
    ]);
    expect(cardapio.categorias[0]).toEqual(lanches);
    expect(cardapio.categorias[1]).toEqual(porcoes);
    expect(cardapio.produtos).toEqual([]);
    expect(cardapio.gruposOpcoes).toEqual([]);
  });

  const produto = (
    categoriaId: string,
    ordem: number,
    gruposOpcoesIds: string[] = [],
  ) => ({
    categoriaId,
    nome: `Produto ${ordem}`,
    descricao: '',
    preco: 1000,
    esgotado: false,
    ordem,
    gruposOpcoesIds,
    fotoChave: null,
  });

  it('devolve os produtos da loja pela ordem da categoria e depois por ordem, sem foto', async () => {
    const bebidas = await repositorio.inserir(ANA, {
      nome: 'Bebidas',
      ordem: 1,
      ativa: true,
    });
    const lanches = await repositorio.inserir(ANA, {
      nome: 'Lanches',
      ordem: 0,
      ativa: false,
    });
    const suco = await produtos.inserir(ANA, produto(bebidas.id, 0));
    const salada = await produtos.inserir(ANA, produto(lanches.id, 1));
    await produtos.inserir(BETO, produto(lanches.id, 0));
    const burger = await produtos.inserir(ANA, {
      ...produto(lanches.id, 0),
      fotoChave: 'chave-da-foto.webp',
    });

    const cardapio = await cardapioDe(ANA);

    expect(cardapioPainelSchema.parse(cardapio)).toEqual(cardapio);
    const semChave = ({ fotoChave: _, ...p }: typeof suco) => p;
    expect(cardapio.produtos).toEqual([
      {
        ...semChave(burger),
        fotoUrl: `${URL_IMAGENS_TESTE}/chave-da-foto.webp`,
      },
      ...[salada, suco].map((p) => ({ ...semChave(p), fotoUrl: null })),
    ]);
  });

  it('devolve os grupos de opções da loja por nome, com quantos produtos da loja usam cada um', async () => {
    const dados = (nome: string) => ({
      nome,
      minimo: 0,
      maximo: 1,
      opcoes: [{ nome: 'Única', precoAdicional: 0, esgotada: false }],
    });
    const molhos = await grupos.inserir(ANA, dados('Molhos'));
    await grupos.inserir(BETO, dados('Bordas'));
    const adicionais = await grupos.inserir(ANA, dados('Adicionais'));

    const cardapio = await cardapioDe(ANA);

    expect(cardapioPainelSchema.parse(cardapio)).toEqual(cardapio);
    expect(cardapio.gruposOpcoes).toEqual([
      { ...adicionais, quantidadeProdutos: 0 },
      { ...molhos, quantidadeProdutos: 0 },
    ]);

    const lanches = await repositorio.inserir(ANA, {
      nome: 'Lanches',
      ordem: 0,
      ativa: true,
    });
    await produtos.inserir(
      ANA,
      produto(lanches.id, 0, [molhos.id, adicionais.id]),
    );
    await produtos.inserir(ANA, produto(lanches.id, 1, [molhos.id]));
    await produtos.inserir(BETO, produto(lanches.id, 0, [adicionais.id]));

    expect(
      (await cardapioDe(ANA)).gruposOpcoes.map(
        ({ nome, quantidadeProdutos }) => [nome, quantidadeProdutos],
      ),
    ).toEqual([
      ['Adicionais', 1],
      ['Molhos', 2],
    ]);
  });
});
