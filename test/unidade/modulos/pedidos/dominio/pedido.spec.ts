import type {
  CriarPedidoEntrada,
  EnderecoEntrega,
} from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import type { ProdutoParaPedido } from '../../../../../src/modulos/cardapio/dominio/produto-para-pedido';
import {
  SEM_CUPOM,
  type DescontoDoPedido,
} from '../../../../../src/modulos/pedidos/dominio/cupom-do-pedido';
import {
  conferirCarrinho,
  conferirPedido,
  garantirLojaDisponivel,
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

const DELIVERY = {
  tipo: 'delivery',
  endereco: ENDERECO,
  taxaEsperada: 500,
} as const;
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
  prazoAceiteMinutos: 15,
  modoEntrega: 'bairro',
  zona: { taxa: 500, bairro: 'Centro', cidade: 'Santos' },
  raio: null,
  produtos: [LANCHE],
  ...campos,
});

/** As duas fases da criação, com o cupom do passo 6a entre elas (seção 11.29). */
const conferir = (
  e: EntradaConferida,
  c: ContextoDoPedido,
  desconto: DescontoDoPedido = SEM_CUPOM,
) => {
  garantirLojaDisponivel(c);
  return conferirPedido(conferirCarrinho(e, c), desconto, e.pagamento, c);
};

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
    const erro = erroDe(() => conferir(pix, contexto()));

    expect(erro.codigo).toBe('PIX_INDISPONIVEL');
    expect(erro.message).toBe(
      'Esta loja não está aceitando PIX agora. Escolha outra forma de pagamento.',
    );
    expect(erro.detalhes.map((d) => d.campo)).toEqual(['pagamento.forma']);
  });

  it('loja com o provedor conectado: aceita, sem troco', () => {
    const conferido = conferir(pix, contexto({ pixDisponivel: true }));

    expect(conferido).toMatchObject({ formaPagamento: 'pix', trocoPara: null });
  });

  it('Dinheiro e Cartão seguem aceitos sem o provedor (E3-3)', () => {
    expect(conferir(entrada(), contexto()).formaPagamento).toBe(
      'cartao_entrega',
    );
  });

  it('o pedido mínimo é conferido antes do PIX (ordem da seção 11.10)', () => {
    const erro = erroDe(() => conferir(pix, contexto({ pedidoMinimo: 99999 })));

    expect(erro.codigo).toBe('PEDIDO_MINIMO_NAO_ATINGIDO');
  });
});

describe('conferirPedido (ARQUITETURA.md, seção 11.10, passos 4 a 8)', () => {
  it('Delivery: itens copiados, taxa da zona e total = subtotal + taxa (seção 5.2, RF11)', () => {
    expect(conferir(entrada(), contexto())).toEqual({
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
      calculoEntrega: expect.objectContaining({ modo: 'bairro' }) as object,
      total: 3500,
      formaPagamento: 'cartao_entrega',
      trocoPara: null,
      cupom: null,
      prazoAceiteMinutos: 15,
    });
  });

  it('Retirada: sem endereço, sem taxa, mesmo sem zona', () => {
    expect(
      conferir(entrada({ entrega: RETIRADA }), contexto({ zona: null })),
    ).toMatchObject({
      tipo: 'retirada',
      endereco: null,
      taxaEntrega: 0,
      total: 3000,
    });
  });

  it('Dinheiro com troco: guarda o "troco para" (seção 5.3)', () => {
    expect(
      conferir(
        entrada({ pagamento: { forma: 'dinheiro', trocoPara: 5000 } }),
        contexto(),
      ),
    ).toMatchObject({ formaPagamento: 'dinheiro', trocoPara: 5000 });
  });

  it('passo 4: loja indisponível, com a mensagem da loja (RF20, RF24, E2-9)', () => {
    const erro = erroDe(() =>
      conferir(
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
    const erro = erroDe(() => conferir(entrada(), contexto({ zona: null })));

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
      erroDe(() => conferir(entrada(), contexto({ produtos: [] }))).codigo,
    ).toBe('CARRINHO_DESATUALIZADO');
  });

  it('passo 7: pedido mínimo sobre o subtotal, só no Delivery (RF25, E2-5)', () => {
    const minimo = contexto({ pedidoMinimo: 3001 });

    expect(erroDe(() => conferir(entrada(), minimo)).message).toBe(
      'Faltam R$ 0,01 para o pedido mínimo de R$ 30,01.',
    );
    expect(conferir(entrada({ entrega: RETIRADA }), minimo).subtotal).toBe(
      3000,
    );
  });

  it('passo 8: troco menor que o total', () => {
    expect(
      erroDe(() =>
        conferir(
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
        conferir(
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 1 } }),
          ctx,
        ),
      ).codigo,
    ).toBe(codigo);
  });

  it('mínimo antes do troco', () => {
    expect(
      erroDe(() =>
        conferir(
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 1 } }),
          contexto({ pedidoMinimo: 99999 }),
        ),
      ).codigo,
    ).toBe('PEDIDO_MINIMO_NAO_ATINGIDO');
  });
});

describe('conferirPedido com cupom (seções 5.2 e 11.29)', () => {
  const BEMVINDO: DescontoDoPedido = {
    desconto: 500,
    cupom: { cupomId: 'c1', codigo: 'BEMVINDO' },
  };

  it('Delivery: total = subtotal − desconto + taxa, e o cupom vai no pedido', () => {
    expect(conferir(entrada(), contexto(), BEMVINDO)).toMatchObject({
      subtotal: 3000,
      desconto: 500,
      taxaEntrega: 500,
      total: 3000,
      cupom: { cupomId: 'c1', codigo: 'BEMVINDO' },
    });
  });

  it('Retirada: total = subtotal − desconto', () => {
    expect(
      conferir(entrada({ entrega: RETIRADA }), contexto(), BEMVINDO).total,
    ).toBe(2500);
  });

  it('o troco é comparado ao total com desconto', () => {
    const dinheiro = (trocoPara: number) =>
      entrada({ pagamento: { forma: 'dinheiro', trocoPara } });

    expect(conferir(dinheiro(3000), contexto(), BEMVINDO)).toMatchObject({
      trocoPara: 3000,
    });
    expect(
      erroDe(() => conferir(dinheiro(2999), contexto(), BEMVINDO)).codigo,
    ).toBe('TROCO_INSUFICIENTE');
  });

  it('o pedido mínimo é comparado ao subtotal antes do desconto: subtotal igual ao mínimo com cupom é aceito', () => {
    expect(
      conferir(entrada(), contexto({ pedidoMinimo: 3000 }), BEMVINDO).total,
    ).toBe(3000);
    expect(
      erroDe(() =>
        conferir(entrada(), contexto({ pedidoMinimo: 3001 }), BEMVINDO),
      ).codigo,
    ).toBe('PEDIDO_MINIMO_NAO_ATINGIDO');
  });

  it('o carrinho conferido traz o subtotal que o cupom avalia', () => {
    expect(conferirCarrinho(entrada(), contexto()).subtotal).toBe(3000);
  });
});

describe('novoPedido (ARQUITETURA.md, seção 11.10, "Pedido gravado")', () => {
  it('nasce novo, com o status inicial no histórico, sem previsão e com o token e a chave', () => {
    const instante = new Date('2026-11-20T22:00:00.000Z');
    const conferido = conferir(entrada(), contexto());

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
      origemCancelamento: null,
      canceladoEm: null,
      prazoAceiteMinutos: 15,
      limiteAceiteEm: new Date('2026-11-20T22:15:00.000Z'),
      entregador: null,
      previsaoEm: null,
      tokenAcompanhamento: 'token',
      chaveIdempotencia: 'chave',
    });
  });

  it('com PIX, nasce aguardando o pagamento, com esse status no histórico (seção 11.16, passo 9)', () => {
    const instante = new Date('2026-11-20T22:00:00.000Z');
    const pedido = novoPedido({
      conferido: conferir(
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
    // Seção 5.7: o tempo aguardando o PIX não conta; o prazo nasce na confirmação.
    expect(pedido.prazoAceiteMinutos).toBeNull();
    expect(pedido.limiteAceiteEm).toBeNull();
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

describe('entrega do pedido: modo, disponibilidade e taxa (seção 5.6, RF16, RF20; p20, p22, p23; S6-13, S6-14)', () => {
  const PONTO = { latitude: -23.9608, longitude: -46.3336 };
  const MEDICAO = {
    taxa: 800,
    distanciaMetros: 2300,
    faixaTetoMetros: 3000,
    origemMedicao: 'rota',
  } as const;
  const noRaio = (campos: Partial<ContextoDoPedido> = {}) =>
    contexto({ modoEntrega: 'raio', zona: null, raio: MEDICAO, ...campos });
  const entradaNoRaio = (taxaEsperada = 800) =>
    entrada({
      entrega: { ...DELIVERY, pontoEntrega: PONTO, taxaEsperada },
    });
  const codigoDe = (e: EntradaConferida, c: ContextoDoPedido) =>
    erroDe(() => conferir(e, c)).codigo;

  it('modo bairro: guarda a cópia da zona aplicada e os campos do raio nulos', () => {
    expect(conferir(entrada(), contexto()).calculoEntrega).toEqual({
      modo: 'bairro',
      bairro: 'Centro',
      cidade: 'Santos',
      distanciaMetros: null,
      faixaTetoMetros: null,
      origemMedicao: null,
      pontoEntrega: null,
    });
  });

  it('modo raio: a taxa é a da faixa, e o pedido guarda distância, teto, origem e ponto', () => {
    const conferido = conferir(entradaNoRaio(), noRaio());

    expect(conferido).toMatchObject({ taxaEntrega: 800, total: 3800 });
    expect(conferido.calculoEntrega).toEqual({
      modo: 'raio',
      bairro: null,
      cidade: null,
      distanciaMetros: 2300,
      faixaTetoMetros: 3000,
      origemMedicao: 'rota',
      pontoEntrega: PONTO,
    });
  });

  it('a medição por contingência fica gravada como contingencia', () => {
    const conferido = conferir(
      entradaNoRaio(),
      noRaio({ raio: { ...MEDICAO, origemMedicao: 'contingencia' } }),
    );

    expect(conferido.calculoEntrega?.origemMedicao).toBe('contingencia');
  });

  it('Retirada não grava cálculo de entrega', () => {
    expect(
      conferir(entrada({ entrega: RETIRADA }), contexto()).calculoEntrega,
    ).toBeNull();
  });

  it('S6-14: ponto no modo bairro e ponto ausente (ou nulo) no modo raio são MODO_ENTREGA_DIFERENTE', () => {
    expect(codigoDe(entradaNoRaio(500), contexto())).toBe(
      'MODO_ENTREGA_DIFERENTE',
    );
    expect(codigoDe(entrada(), noRaio())).toBe('MODO_ENTREGA_DIFERENTE');
    expect(
      codigoDe(
        entrada({ entrega: { ...DELIVERY, pontoEntrega: null } }),
        noRaio(),
      ),
    ).toBe('MODO_ENTREGA_DIFERENTE');
  });

  it('o modo vem antes da disponibilidade e da taxa', () => {
    expect(
      codigoDe(
        entrada({ entrega: { ...DELIVERY, taxaEsperada: 1 } }),
        noRaio({ raio: null }),
      ),
    ).toBe('MODO_ENTREGA_DIFERENTE');
  });

  it('p22: fora do raio é ENDERECO_FORA_DO_RAIO, antes de conferir a taxa', () => {
    const erro = erroDe(() =>
      conferir(entradaNoRaio(1), noRaio({ raio: null })),
    );

    expect(erro.codigo).toBe('ENDERECO_FORA_DO_RAIO');
  });

  it('a disponibilidade vem antes da taxa também no modo bairro', () => {
    expect(
      codigoDe(
        entrada({ entrega: { ...DELIVERY, taxaEsperada: 1 } }),
        contexto({ zona: null }),
      ),
    ).toBe('BAIRRO_NAO_ATENDIDO');
  });

  it('p23: taxa diferente da esperada, nos dois modos, diz os dois valores', () => {
    const noBairro = erroDe(() =>
      conferir(
        entrada({ entrega: { ...DELIVERY, taxaEsperada: 450 } }),
        contexto(),
      ),
    );
    const noRaioErro = erroDe(() => conferir(entradaNoRaio(700), noRaio()));

    expect(noBairro.codigo).toBe('TAXA_ENTREGA_ALTERADA');
    expect(noBairro.message).toBe(
      'A taxa de entrega mudou de R$ 4,50 para R$ 5,00. Confira e finalize de novo.',
    );
    expect(noRaioErro.codigo).toBe('TAXA_ENTREGA_ALTERADA');
    expect(noRaioErro.message).toBe(
      'A taxa de entrega mudou de R$ 7,00 para R$ 8,00. Confira e finalize de novo.',
    );
  });

  it('a taxa vem antes do resto: carrinho desatualizado só aparece com a taxa igual', () => {
    const e = entrada({
      entrega: { ...DELIVERY, taxaEsperada: 1 },
      itens: [{ ...entrada().itens[0], precoUnitarioEsperado: 1 }],
    });

    expect(codigoDe(e, contexto())).toBe('TAXA_ENTREGA_ALTERADA');
  });

  it('a loja indisponível vem antes de tudo da entrega', () => {
    expect(() =>
      garantirLojaDisponivel(contexto({ indisponibilidade: 'Fechada.' })),
    ).toThrow('Fechada.');
  });
});
