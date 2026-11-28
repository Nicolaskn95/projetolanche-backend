import { VALOR_MAXIMO_CENTAVOS } from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  calcularTotais,
  garantirPedidoMinimo,
  pagamentoDoPedido,
  precoUnitario,
  somarSubtotal,
  totalDoItem,
} from '../../../../../src/modulos/pedidos/dominio/valores';

function erroDe(acao: () => unknown): ErroAplicacao {
  try {
    acao();
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  }
  throw new Error('nenhum erro lançado');
}

describe('cálculo do total (seção 5.2)', () => {
  it('soma os adicionais escolhidos ao preço base', () => {
    expect(precoUnitario(2000, [])).toBe(2000);
    expect(
      precoUnitario(2000, [
        { precoAdicional: 400 },
        { precoAdicional: 0 },
        { precoAdicional: 150 },
      ]),
    ).toBe(2550);
  });

  it('multiplica o preço unitário pela quantidade', () => {
    expect(totalDoItem(2550, 1)).toBe(2550);
    expect(totalDoItem(2550, 3)).toBe(7650);
  });

  it('na Retirada: subtotal de vários itens, sem taxa e desconto 0', () => {
    expect(
      calcularTotais(
        somarSubtotal([{ total: 7650 }, { total: 1200 }, { total: 50 }]),
        {
          tipo: 'retirada',
        },
        0,
      ),
    ).toEqual({ subtotal: 8900, desconto: 0, taxaEntrega: 0, total: 8900 });
  });

  it('no Delivery soma a taxa da zona ao total, e não ao subtotal', () => {
    expect(
      calcularTotais(
        somarSubtotal([{ total: 7650 }, { total: 1200 }]),
        {
          tipo: 'delivery',
          taxaEntrega: 700,
        },
        0,
      ),
    ).toEqual({ subtotal: 8850, desconto: 0, taxaEntrega: 700, total: 9550 });
  });

  it('aceita o total igual a VALOR_MAXIMO_CENTAVOS', () => {
    expect(
      calcularTotais(
        somarSubtotal([{ total: VALOR_MAXIMO_CENTAVOS - 700 }]),
        {
          tipo: 'delivery',
          taxaEntrega: 700,
        },
        0,
      ).total,
    ).toBe(VALOR_MAXIMO_CENTAVOS);
  });

  it('recusa o total acima de VALOR_MAXIMO_CENTAVOS com VALIDACAO no campo itens', () => {
    const erro = erroDe(() =>
      calcularTotais(
        somarSubtotal([{ total: VALOR_MAXIMO_CENTAVOS - 700 }]),
        {
          tipo: 'delivery',
          taxaEntrega: 701,
        },
        0,
      ),
    );
    expect(erro.codigo).toBe('VALIDACAO');
    expect(erro.message).toBe('Confira os campos informados.');
    expect(erro.detalhes).toEqual([
      {
        campo: 'itens',
        mensagem: 'O valor do pedido é maior que o permitido.',
      },
    ]);
  });
});

describe('cálculo do total com desconto (seção 5.2)', () => {
  const delivery = { tipo: 'delivery', taxaEntrega: 700 } as const;

  it('total = subtotal − desconto + taxa, no Delivery', () => {
    expect(calcularTotais(4000, delivery, 500)).toEqual({
      subtotal: 4000,
      desconto: 500,
      taxaEntrega: 700,
      total: 4200,
    });
  });

  it('total = subtotal − desconto, na Retirada', () => {
    expect(calcularTotais(4000, { tipo: 'retirada' }, 500)).toEqual({
      subtotal: 4000,
      desconto: 500,
      taxaEntrega: 0,
      total: 3500,
    });
  });

  it('o desconto é limitado ao subtotal e nunca entra na taxa', () => {
    expect(calcularTotais(400, delivery, 900)).toEqual({
      subtotal: 400,
      desconto: 400,
      taxaEntrega: 700,
      total: 700,
    });
    expect(calcularTotais(400, delivery, 400).total).toBe(700);
  });

  it('o máximo é conferido antes do desconto', () => {
    expect(
      erroDe(() => calcularTotais(VALOR_MAXIMO_CENTAVOS - 699, delivery, 5000))
        .codigo,
    ).toBe('VALIDACAO');
  });
});

describe('troco (seção 5.3)', () => {
  it('sem "troco para" não há troco', () => {
    expect(
      pagamentoDoPedido({ forma: 'dinheiro', trocoPara: null }, 3500),
    ).toEqual({
      forma: 'dinheiro',
      trocoPara: null,
      troco: null,
    });
  });

  it('"troco para" igual ao total é aceito, com troco 0', () => {
    expect(
      pagamentoDoPedido({ forma: 'dinheiro', trocoPara: 3500 }, 3500),
    ).toEqual({
      forma: 'dinheiro',
      trocoPara: 3500,
      troco: 0,
    });
  });

  it('troco a levar = troco para − total', () => {
    expect(
      pagamentoDoPedido({ forma: 'dinheiro', trocoPara: 5000 }, 3500).troco,
    ).toBe(1500);
  });

  it('um centavo abaixo do total é TROCO_INSUFICIENTE no campo pagamento.trocoPara', () => {
    const erro = erroDe(() =>
      pagamentoDoPedido({ forma: 'dinheiro', trocoPara: 3499 }, 3500),
    );
    expect(erro.codigo).toBe('TROCO_INSUFICIENTE');
    expect(erro.message).toBe(
      'O troco precisa ser para um valor igual ou maior que o total do pedido.',
    );
    expect(erro.detalhes).toEqual([
      {
        campo: 'pagamento.trocoPara',
        mensagem: 'Informe um valor igual ou maior que R$ 35,00.',
      },
    ]);
  });

  it('Cartão na Entrega não tem troco', () => {
    expect(pagamentoDoPedido({ forma: 'cartao_entrega' }, 3500)).toEqual({
      forma: 'cartao_entrega',
      trocoPara: null,
      troco: null,
    });
  });
});

describe('pedido mínimo (RF25), só no Delivery (E2-5)', () => {
  it('subtotal abaixo do mínimo é recusado no Delivery, com quanto falta', () => {
    const erro = erroDe(() => garantirPedidoMinimo(2250, 3000, 'delivery'));
    expect(erro.codigo).toBe('PEDIDO_MINIMO_NAO_ATINGIDO');
    expect(erro.message).toBe(
      'Faltam R$ 7,50 para o pedido mínimo de R$ 30,00.',
    );
    expect(erro.detalhes).toEqual([]);
  });

  it('um centavo abaixo do mínimo também é recusado', () => {
    expect(
      erroDe(() => garantirPedidoMinimo(2999, 3000, 'delivery')).message,
    ).toBe('Faltam R$ 0,01 para o pedido mínimo de R$ 30,00.');
  });

  it('subtotal igual ao mínimo é aceito no Delivery', () => {
    expect(() => garantirPedidoMinimo(3000, 3000, 'delivery')).not.toThrow();
  });

  it('subtotal abaixo do mínimo é aceito na Retirada', () => {
    expect(() => garantirPedidoMinimo(100, 3000, 'retirada')).not.toThrow();
  });

  it('mínimo zero nunca recusa', () => {
    expect(() => garantirPedidoMinimo(0, 0, 'delivery')).not.toThrow();
    expect(() => garantirPedidoMinimo(1, 0, 'delivery')).not.toThrow();
  });
});
