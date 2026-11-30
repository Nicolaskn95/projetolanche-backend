import { CorrelacaoPedidos } from '../../desempenho/correlacao';

describe('CorrelacaoPedidos', () => {
  it('mede da resposta da criacao ate o pedido:recebido (resposta primeiro)', () => {
    const c = new CorrelacaoPedidos();
    c.respostaRecebida('loja-a#1', 1000);
    c.eventoRecebido('loja-a#1', 1450);
    expect(c.tempos()).toEqual([450]);
  });

  it('o evento pode chegar antes da resposta: o tempo e 0, nao negativo', () => {
    const c = new CorrelacaoPedidos();
    c.eventoRecebido('loja-a#1', 1000);
    c.respostaRecebida('loja-a#1', 1030);
    expect(c.tempos()).toEqual([0]);
  });

  it('pedidos de lojas diferentes com o mesmo numero nao se misturam', () => {
    const c = new CorrelacaoPedidos();
    c.respostaRecebida('a#1', 0);
    c.respostaRecebida('b#1', 0);
    c.eventoRecebido('b#1', 300);
    c.eventoRecebido('a#1', 100);
    expect([...c.tempos()].sort((x, y) => x - y)).toEqual([100, 300]);
  });

  it('lista como sem evento so o pedido criado que nunca recebeu pedido:recebido', () => {
    const c = new CorrelacaoPedidos();
    c.respostaRecebida('a#1', 0);
    c.respostaRecebida('a#2', 0);
    c.eventoRecebido('a#1', 10);
    c.eventoRecebido('a#9', 10);
    expect(c.semEvento()).toEqual(['a#2']);
  });

  it('evento repetido nao conta duas vezes', () => {
    const c = new CorrelacaoPedidos();
    c.respostaRecebida('a#1', 0);
    c.eventoRecebido('a#1', 10);
    c.eventoRecebido('a#1', 99);
    expect(c.tempos()).toEqual([10]);
  });
});
