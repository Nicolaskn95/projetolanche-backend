import type { ItemPedidoEntrada } from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import type { ProdutoParaPedido } from '../../../../../src/modulos/cardapio/dominio/produto-para-pedido';
import { itensDoPedido } from '../../../../../src/modulos/pedidos/dominio/carrinho';

const PAO = {
  id: 'o-pao-1',
  nome: 'Pão australiano',
  precoAdicional: 200,
  esgotada: false,
};
const BRIOCHE = {
  id: 'o-pao-2',
  nome: 'Brioche',
  precoAdicional: 0,
  esgotada: false,
};
const BACON = {
  id: 'o-ad-1',
  nome: 'Bacon',
  precoAdicional: 400,
  esgotada: false,
};
const CHEDDAR = {
  id: 'o-ad-2',
  nome: 'Cheddar',
  precoAdicional: 300,
  esgotada: false,
};

/** X-Burger: pão obrigatório (escolha 1) e até 2 adicionais. */
const xBurger = (
  campos: Partial<ProdutoParaPedido> = {},
): ProdutoParaPedido => ({
  id: 'p-xburger',
  nome: 'X-Burger',
  preco: 2000,
  esgotado: false,
  categoriaAtiva: true,
  grupos: [
    { id: 'g-pao', nome: 'Pão', minimo: 1, maximo: 1, opcoes: [PAO, BRIOCHE] },
    {
      id: 'g-ad',
      nome: 'Adicionais',
      minimo: 0,
      maximo: 2,
      opcoes: [BACON, CHEDDAR],
    },
  ],
  ...campos,
});

const refri: ProdutoParaPedido = {
  id: 'p-refri',
  nome: 'Refrigerante',
  preco: 600,
  esgotado: false,
  categoriaAtiva: true,
  grupos: [],
};

const item = (campos: Partial<ItemPedidoEntrada> = {}): ItemPedidoEntrada => ({
  produtoId: 'p-xburger',
  quantidade: 2,
  observacao: 'tirar picles',
  opcoes: [
    { grupoId: 'g-ad', opcaoId: 'o-ad-2' },
    { grupoId: 'g-ad', opcaoId: 'o-ad-1' },
    { grupoId: 'g-pao', opcaoId: 'o-pao-1' },
  ],
  precoUnitarioEsperado: 2900,
  ...campos,
});

const itemRefri = (
  campos: Partial<ItemPedidoEntrada> = {},
): ItemPedidoEntrada => ({
  produtoId: 'p-refri',
  quantidade: 1,
  observacao: null,
  opcoes: [],
  precoUnitarioEsperado: 600,
  ...campos,
});

function divergencias(
  itens: readonly ItemPedidoEntrada[],
  produtos: readonly ProdutoParaPedido[],
): unknown {
  try {
    itensDoPedido(itens, produtos);
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroAplicacao);
    const { codigo, message, detalhes } = erro as ErroAplicacao;
    expect(codigo).toBe('CARRINHO_DESATUALIZADO');
    expect(message).toBe(
      'O cardápio mudou desde que você montou o carrinho. Confira os itens destacados.',
    );
    return detalhes;
  }
  throw new Error('nenhum erro lançado');
}

const so = (mensagem: string) => [{ campo: 'itens.0', mensagem }];

describe('itensDoPedido: conferência do carrinho com o cardápio (seção 5.6)', () => {
  it('copia o item com nome, preço base e opções na ordem do produto e do grupo, não na enviada', () => {
    expect(itensDoPedido([item(), itemRefri()], [refri, xBurger()])).toEqual([
      {
        produtoId: 'p-xburger',
        nome: 'X-Burger',
        precoUnitario: 2000,
        quantidade: 2,
        observacao: 'tirar picles',
        opcoes: [
          {
            grupoId: 'g-pao',
            nomeGrupo: 'Pão',
            opcaoId: 'o-pao-1',
            nome: 'Pão australiano',
            precoAdicional: 200,
          },
          {
            grupoId: 'g-ad',
            nomeGrupo: 'Adicionais',
            opcaoId: 'o-ad-1',
            nome: 'Bacon',
            precoAdicional: 400,
          },
          {
            grupoId: 'g-ad',
            nomeGrupo: 'Adicionais',
            opcaoId: 'o-ad-2',
            nome: 'Cheddar',
            precoAdicional: 300,
          },
        ],
        total: 5800,
      },
      {
        produtoId: 'p-refri',
        nome: 'Refrigerante',
        precoUnitario: 600,
        quantidade: 1,
        observacao: null,
        opcoes: [],
        total: 600,
      },
    ]);
  });

  describe('uma divergência de cada linha da tabela (ARQUITETURA.md, seção 11.10)', () => {
    it('produto que a porta não devolveu (inexistente ou de outra loja, RNF14)', () => {
      expect(divergencias([item()], [refri])).toEqual(
        so('Este item não está mais no cardápio.'),
      );
    });

    it('produto em categoria pausada', () => {
      expect(
        divergencias([item()], [xBurger({ categoriaAtiva: false })]),
      ).toEqual(so('Este item não está mais no cardápio.'));
    });

    it('produto esgotado', () => {
      expect(divergencias([item()], [xBurger({ esgotado: true })])).toEqual(
        so('X-Burger esgotou.'),
      );
    });

    const OPCOES_MUDARAM = so(
      'As opções de X-Burger mudaram. Escolha de novo.',
    );

    it('grupo que não é mais do produto', () => {
      const semAdicionais = xBurger({ grupos: [xBurger().grupos[0]] });
      expect(divergencias([item()], [semAdicionais])).toEqual(OPCOES_MUDARAM);
    });

    it('opção que não existe mais no grupo', () => {
      const opcoes = [{ grupoId: 'g-pao', opcaoId: 'o-sumiu' }];
      expect(divergencias([item({ opcoes })], [xBurger()])).toEqual(
        OPCOES_MUDARAM,
      );
    });

    it('grupo obrigatório sem escolha', () => {
      const opcoes = [{ grupoId: 'g-ad', opcaoId: 'o-ad-1' }];
      expect(divergencias([item({ opcoes })], [xBurger()])).toEqual(
        OPCOES_MUDARAM,
      );
    });

    it('escolhas abaixo do mínimo', () => {
      const [pao, adicionais] = xBurger().grupos;
      const minimoDois = xBurger({
        grupos: [pao, { ...adicionais, minimo: 3, maximo: 3 }],
      });
      expect(divergencias([item()], [minimoDois])).toEqual(OPCOES_MUDARAM);
    });

    it('escolhas acima do máximo', () => {
      const [pao, adicionais] = xBurger().grupos;
      const maximoUm = xBurger({ grupos: [pao, { ...adicionais, maximo: 1 }] });
      expect(divergencias([item()], [maximoUm])).toEqual(OPCOES_MUDARAM);
    });

    it('opção esgotada', () => {
      const [pao, adicionais] = xBurger().grupos;
      const semBacon = xBurger({
        grupos: [
          pao,
          { ...adicionais, opcoes: [{ ...BACON, esgotada: true }, CHEDDAR] },
        ],
      });
      expect(divergencias([item()], [semBacon])).toEqual(
        so('Bacon esgotou em X-Burger.'),
      );
    });

    it('preço unitário calculado diferente do esperado: do esperado para o calculado', () => {
      expect(divergencias([item()], [xBurger({ preco: 2200 })])).toEqual(
        so('O preço de X-Burger mudou de R$ 29,00 para R$ 31,00.'),
      );
      expect(
        divergencias([itemRefri({ precoUnitarioEsperado: 2000 })], [refri]),
      ).toEqual(so('O preço de Refrigerante mudou de R$ 20,00 para R$ 6,00.'));
    });
  });

  it('junta todas as linhas divergentes, cada uma no campo do índice enviado', () => {
    expect(
      divergencias(
        [
          itemRefri(),
          item({ produtoId: 'p-sumiu' }),
          itemRefri(),
          item({ precoUnitarioEsperado: 1 }),
        ],
        [refri, xBurger()],
      ),
    ).toEqual([
      { campo: 'itens.1', mensagem: 'Este item não está mais no cardápio.' },
      {
        campo: 'itens.3',
        mensagem: 'O preço de X-Burger mudou de R$ 0,01 para R$ 29,00.',
      },
    ]);
  });

  describe('só a primeira divergência de cada linha, na ordem da tabela', () => {
    const [pao, adicionais] = xBurger().grupos;
    const baconEsgotado = {
      ...adicionais,
      opcoes: [{ ...BACON, esgotada: true }, CHEDDAR],
    };

    it('categoria pausada vence esgotado', () => {
      const produto = xBurger({ categoriaAtiva: false, esgotado: true });
      expect(divergencias([item()], [produto])).toEqual(
        so('Este item não está mais no cardápio.'),
      );
    });

    it('esgotado vence opções mudadas', () => {
      const produto = xBurger({ esgotado: true, grupos: [] });
      expect(divergencias([item()], [produto])).toEqual(
        so('X-Burger esgotou.'),
      );
    });

    it('opções mudadas vencem opção esgotada', () => {
      const produto = xBurger({
        grupos: [pao, { ...baconEsgotado, maximo: 1 }],
      });
      expect(divergencias([item()], [produto])).toEqual(
        so('As opções de X-Burger mudaram. Escolha de novo.'),
      );
    });

    it('opção esgotada vence preço: a primeira esgotada na ordem do produto', () => {
      const produto = xBurger({
        preco: 9900,
        grupos: [
          pao,
          {
            ...baconEsgotado,
            opcoes: [
              { ...BACON, esgotada: true },
              { ...CHEDDAR, esgotada: true },
            ],
          },
        ],
      });
      expect(divergencias([item()], [produto])).toEqual(
        so('Bacon esgotou em X-Burger.'),
      );
    });
  });
});
