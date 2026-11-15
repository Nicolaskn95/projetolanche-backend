import { cardapioPainelSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ObterCardapioPainel } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';
import { RepositorioCategoriasMemoria } from '../../../../../apoio/repositorio-categorias.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ObterCardapioPainel (tela de gestão do cardápio, RF08)', () => {
  it('devolve as categorias da loja, ativas e inativas, por ordem; produtos e grupos vazios até B8 e B9', async () => {
    const repositorio = new RepositorioCategoriasMemoria();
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

    const cardapio = await new ObterCardapioPainel(repositorio).obter(ANA);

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
});
