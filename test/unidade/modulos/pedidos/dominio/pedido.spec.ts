import type {
  CriarPedidoEntrada,
  EnderecoEntrega,
} from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import type { ProdutoParaPedido } from '../../../../../src/modulos/cardapio/dominio/produto-para-pedido';
import {
  conferirPedido,
  novoPedido,
  statusInicial,
  type ContextoDoPedido,
} from '../../../../../src/modulos/pedidos/dominio/pedido';

const ENDERECO: EnderecoEntrega = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};

const LANCHE: ProdutoParaPedido = {
  id: 'p-lanche',
  nome: 'X-Burger',
  preco: 1500,
  esgotado: false,
  categoriaAtiva: true,
  grupos: [],
};

const DELIVERY = { tipo: 'delivery', endereco: ENDERECO } as const;
const RETIRADA = { tipo: 'retirada' } as const;

type EntradaConferida = Pick<
  CriarPedidoEntrada,
  'itens' | 'entrega' | 'pagamento'
>;

const entrada = (campos: Partial<EntradaConferida> = {}): EntradaConferida => ({
  itens: [
    {
      produtoId: 'p-lanche',
      quantidade: 2,
      observacao: null,
      opcoes: [],
      precoUnitarioEsperado: 1500,
    },
  ],
  entrega: DELIVERY,
  pagamento: { forma: 'cartao_entrega' },
  ...campos,
});

const contexto = (
  campos: Partial<ContextoDoPedido> = {},
): ContextoDoPedido => ({
  indisponibilidade: null,
  pixDisponivel: false,
  pedidoMinimo: 0,
  zona: { taxa: 500 },
  produtos: [LANCHE],
  ...campos,
});

function erroDe(conferir: () => unknown): ErroAplicacao {
  try {
    conferir();
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  }
  throw new Error('A conferência não recusou.');
}

describe('conferirPedido, forma PIX (seção 11.16, passo 8a; RF06, RF29)', () => {
  const pix = entrada({ pagamento: { forma: 'pix' } });

  it('loja sem o provedor conectado: PIX_INDISPONIVEL no campo pagamento.forma', () => {
    const erro = erroDe(() => conferirPedido(pix, contexto()));

    expect(erro.codigo).toBe('PIX_INDISPONIVEL');
    expect(erro.message).toBe(
      'Esta loja não está aceitando PIX agora. Escolha outra forma de pagamento.',
    );
    expect(erro.detalhes.map((d) => d.campo)).toEqual(['pagamento.forma']);
  });

  it('loja com o provedor conectado: aceita, sem troco', () => {
    const conferido = conferirPedido(pix, contexto({ pixDisponivel: true }));

    expect(conferido).toMatchObject({ formaPagamento: 'pix', trocoPara: null });
  });

  it('Dinheiro e Cartão seguem aceitos sem o provedor (E3-3)', () => {
    expect(conferirPedido(entrada(), contexto()).formaPagamento).toBe(
      'cartao_entrega',
    );
  });

  it('o pedido mínimo é conferido antes do PIX (ordem da seção 11.10)', () => {
    const erro = erroDe(() =>
      conferirPedido(pix, contexto({ pedidoMinimo: 99999 })),
    );

    expect(erro.codigo).toBe('PEDIDO_MINIMO_NAO_ATINGIDO');
  });
});

describe('conferirPedido (ARQUITETURA.md, seção 11.10, passos 4 a 8)', () => {
  it('Delivery: itens copiados, taxa da zona e total = subtotal + taxa (seção 5.2, RF11)', () => {
    expect(conferirPedido(entrada(), contexto())).toEqual({
      itens: [
        {
          produtoId: 'p-lanche',
          nome: 'X-Burger',
          precoUnitario: 1500,
          quantidade: 2,
          observacao: null,
          opcoes: [],
          total: 3000,
        },
      ],
      tipo: 'delivery',
      endereco: ENDERECO,
      subtotal: 3000,
      desconto: 0,
      taxaEntrega: 500,
      total: 3500,
      formaPagamento: 'cartao_entrega',
      trocoPara: null,
    });
  });

  it('Retirada: sem endereço, sem taxa, mesmo sem zona', () => {
    expect(
      conferirPedido(entrada({ entrega: RETIRADA }), contexto({ zona: null })),
    ).toMatchObject({
      tipo: 'retirada',
      endereco: null,
      taxaEntrega: 0,
      total: 3000,
    });
  });

  it('Dinheiro com troco: guarda o "troco para" (seção 5.3)', () => {
    expect(
      conferirPedido(
        entrada({ pagamento: { forma: 'dinheiro', trocoPara: 5000 } }),
        contexto(),
      ),
    ).toMatchObject({ formaPagamento: 'dinheiro', trocoPara: 5000 });
  });

  it('passo 4: loja indisponível, com a mensagem da loja (RF20, RF24, E2-9)', () => {
    const erro = erroDe(() =>
      conferirPedido(
        entrada({ entrega: RETIRADA }),
        contexto({
          indisponibilidade: 'A loja pausou o recebimento de pedidos.',
        }),
      ),
    );

    expect([erro.codigo, erro.message, erro.detalhes]).toEqual([
      'LOJA_INDISPONIVEL',
      'A loja pausou o recebimento de pedidos.',
      [],
    ]);
  });

  it('passo 5: bairro sem zona no Delivery, no campo do bairro, oferecendo a Retirada (RF20)', () => {
    const erro = erroDe(() =>
      conferirPedido(entrada(), contexto({ zona: null })),
    );

    expect([erro.codigo, erro.message, erro.detalhes]).toEqual([
      'BAIRRO_NAO_ATENDIDO',
      'A loja não entrega neste bairro. Você pode escolher a Retirada no Local.',
      [
        {
          campo: 'entrega.endereco.bairro',
          mensagem: 'Bairro fora da área de entrega.',
        },
      ],
    ]);
  });

  it('passo 6: carrinho desatualizado (seção 5.6)', () => {
    expect(
      erroDe(() => conferirPedido(entrada(), contexto({ produtos: [] })))
        .codigo,
    ).toBe('CARRINHO_DESATUALIZADO');
  });

  it('passo 7: pedido mínimo sobre o subtotal, só no Delivery (RF25, E2-5)', () => {
    const minimo = contexto({ pedidoMinimo: 3001 });

    expect(erroDe(() => conferirPedido(entrada(), minimo)).message).toBe(
      'Faltam R$ 0,01 para o pedido mínimo de R$ 30,01.',
    );
    expect(
      conferirPedido(entrada({ entrega: RETIRADA }), minimo).subtotal,
    ).toBe(3000);
  });

  it('passo 8: troco menor que o total', () => {
    expect(
      erroDe(() =>
        conferirPedido(
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 3499 } }),
          contexto(),
        ),
      ).codigo,
    ).toBe('TROCO_INSUFICIENTE');
  });

  it.each([
    [
      'loja antes do bairro',
      contexto({ indisponibilidade: 'Fechada.', zona: null, produtos: [] }),
      'LOJA_INDISPONIVEL',
    ],
    [
      'bairro antes do carrinho',
      contexto({ zona: null, produtos: [] }),
      'BAIRRO_NAO_ATENDIDO',
    ],
    [
      'carrinho antes do mínimo',
      contexto({ produtos: [], pedidoMinimo: 99999 }),
      'CARRINHO_DESATUALIZADO',
    ],
  ])('para no primeiro que falha: %s', (_caso, ctx, codigo) => {
    expect(
      erroDe(() =>
        conferirPedido(
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 1 } }),
          ctx,
        ),
      ).codigo,
    ).toBe(codigo);
  });

  it('mínimo antes do troco', () => {
    expect(
      erroDe(() =>
        conferirPedido(
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 1 } }),
          contexto({ pedidoMinimo: 99999 }),
        ),
      ).codigo,
    ).toBe('PEDIDO_MINIMO_NAO_ATINGIDO');
  });
});

describe('novoPedido (ARQUITETURA.md, seção 11.10, "Pedido gravado")', () => {
  it('nasce novo, com o status inicial no histórico, sem previsão e com o token e a chave', () => {
    const instante = new Date('2026-11-20T22:00:00.000Z');
    const conferido = conferirPedido(entrada(), contexto());

    expect(
      novoPedido({
        conferido,
        numero: 7,
        clienteId: 'c-1',
        cliente: { nome: 'Carla', whatsapp: '13999990000' },
        tokenAcompanhamento: 'token',
        chaveIdempotencia: 'chave',
        instante,
      }),
    ).toEqual({
      ...conferido,
      numero: 7,
      clienteId: 'c-1',
      cliente: { nome: 'Carla', whatsapp: '13999990000' },
      status: 'novo',
      historicoStatus: [{ status: 'novo', em: instante }],
      concluidoEm: null,
      motivoCancelamento: null,
      entregador: null,
      previsaoEm: null,
      tokenAcompanhamento: 'token',
      chaveIdempotencia: 'chave',
    });
  });

  it('com PIX, nasce aguardando o pagamento, com esse status no histórico (seção 11.16, passo 9)', () => {
    const instante = new Date('2026-11-20T22:00:00.000Z');
    const pedido = novoPedido({
      conferido: conferirPedido(
        entrada({ pagamento: { forma: 'pix' } }),
        contexto({ pixDisponivel: true }),
      ),
      numero: 7,
      clienteId: 'c-1',
      cliente: { nome: 'Carla', whatsapp: '13999990000' },
      tokenAcompanhamento: 'token',
      chaveIdempotencia: 'chave',
      instante,
    });

    expect(pedido.status).toBe('aguardando_pagamento');
    expect(pedido.historicoStatus).toEqual([
      { status: 'aguardando_pagamento', em: instante },
    ]);
  });
});

describe('statusInicial (seções 11.10 e 11.16)', () => {
  it('PIX aguarda o pagamento; Dinheiro e Cartão na Entrega nascem novos', () => {
    expect(statusInicial('pix')).toBe('aguardando_pagamento');
    expect(statusInicial('dinheiro')).toBe('novo');
    expect(statusInicial('cartao_entrega')).toBe('novo');
  });
});
