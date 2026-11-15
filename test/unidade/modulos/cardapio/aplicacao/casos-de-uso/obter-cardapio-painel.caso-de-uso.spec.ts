import { cardapioPainelSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ObterCardapioPainel } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';
import { RepositorioCategoriasMemoria } from '../../../../../apoio/repositorio-categorias.memoria';
import { RepositorioGruposOpcoesMemoria } from '../../../../../apoio/repositorio-grupos-opcoes.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ObterCardapioPainel (tela de gestão do cardápio, RF08)', () => {
  let repositorio: RepositorioCategoriasMemoria;
  let grupos: RepositorioGruposOpcoesMemoria;
  let cardapioDe: (
    tenantId: typeof ANA,
  ) => ReturnType<ObterCardapioPainel['obter']>;

  beforeEach(() => {
    repositorio = new RepositorioCategoriasMemoria();
    grupos = new RepositorioGruposOpcoesMemoria();
    const obter = new ObterCardapioPainel(repositorio, grupos);
    cardapioDe = (tenantId) => obter.obter(tenantId);
  });

  it('devolve as categorias da loja, ativas e inativas, por ordem; produtos vazios até B9', async () => {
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

  it('devolve os grupos de opções da loja por nome, com quantidadeProdutos 0 até B9', async () => {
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
  });
});
