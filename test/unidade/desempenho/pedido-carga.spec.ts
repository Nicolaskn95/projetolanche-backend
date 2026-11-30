import { criarPedidoEntradaSchema } from '../../../src/contratos/pedidos/pedidos-publico.contrato';
import {
  montarPedido,
  COMBINACOES,
  type ProdutoCarga,
} from '../../desempenho/pedido-carga';

const produto: ProdutoCarga = { id: '0'.repeat(23) + '1', preco: 1500 };
const zona = {
  cidade: 'Cidade Teste',
  bairro: 'Bairro Teste',
  uf: 'SP' as const,
};

describe('montarPedido', () => {
  it('toda combinacao gera um corpo valido para o contrato do checkout', () => {
    COMBINACOES.forEach((_, i) => {
      const corpo = montarPedido({
        indice: i,
        produto,
        zona,
        telefones: ['1130000001'],
      });
      expect(criarPedidoEntradaSchema.safeParse(corpo).success).toBe(true);
    });
  });

  it('cobre Dinheiro e Cartao na Entrega, Retirada e Delivery, e nunca PIX', () => {
    const corpos = COMBINACOES.map((_, i) =>
      montarPedido({ indice: i, produto, zona, telefones: ['1130000001'] }),
    );
    expect(new Set(corpos.map((c) => c.pagamento.forma))).toEqual(
      new Set(['dinheiro', 'cartao_entrega']),
    );
    expect(new Set(corpos.map((c) => c.entrega.tipo))).toEqual(
      new Set(['retirada', 'delivery']),
    );
  });

  it('usa so os telefones recebidos, em rodizio, e preco e id do produto lido do cardapio', () => {
    const tels = ['1130000001', '1130000002'];
    const a = montarPedido({ indice: 0, produto, zona, telefones: tels });
    const b = montarPedido({ indice: 1, produto, zona, telefones: tels });
    const c = montarPedido({ indice: 2, produto, zona, telefones: tels });
    expect([
      a.cliente.whatsapp,
      b.cliente.whatsapp,
      c.cliente.whatsapp,
    ]).toEqual([tels[0], tels[1], tels[0]]);
    expect(a.itens[0]).toMatchObject({
      produtoId: produto.id,
      precoUnitarioEsperado: 1500,
    });
  });

  it('cada pedido leva uma chave de idempotencia nova', () => {
    const a = montarPedido({
      indice: 0,
      produto,
      zona,
      telefones: ['1130000001'],
    });
    const b = montarPedido({
      indice: 0,
      produto,
      zona,
      telefones: ['1130000001'],
    });
    expect(a.chaveIdempotencia).not.toBe(b.chaveIdempotencia);
  });
});
