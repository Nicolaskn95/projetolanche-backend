import { randomUUID } from 'node:crypto';

import type { CriarPedidoEntrada } from '../../src/contratos/pedidos/pedidos-publico.contrato';

export interface ProdutoCarga {
  id: string;
  /** Preco base lido do cardapio publico, em centavos. */
  preco: number;
}

export interface ZonaCarga {
  cidade: string;
  bairro: string;
  uf: 'SP';
}

/** Dinheiro ou Cartao na Entrega x Retirada ou Delivery (seção 11.49). Sem PIX: nenhuma chamada ao Mercado Pago. */
export const COMBINACOES = [
  { forma: 'dinheiro', tipo: 'retirada' },
  { forma: 'cartao_entrega', tipo: 'retirada' },
  { forma: 'dinheiro', tipo: 'delivery' },
  { forma: 'cartao_entrega', tipo: 'delivery' },
] as const;

export function montarPedido(entrada: {
  indice: number;
  produto: ProdutoCarga;
  zona: ZonaCarga;
  telefones: string[];
}): CriarPedidoEntrada {
  const { indice, produto, zona, telefones } = entrada;
  const combinacao = COMBINACOES[indice % COMBINACOES.length];
  return {
    chaveIdempotencia: randomUUID(),
    cliente: {
      nome: `Cliente Carga ${indice}`,
      whatsapp: telefones[indice % telefones.length],
    },
    itens: [
      {
        produtoId: produto.id,
        quantidade: 1,
        observacao: null,
        opcoes: [],
        precoUnitarioEsperado: produto.preco,
      },
    ],
    entrega:
      combinacao.tipo === 'retirada'
        ? { tipo: 'retirada' }
        : {
            tipo: 'delivery',
            taxaEsperada: 500,
            endereco: {
              cep: '01001000',
              logradouro: 'Rua da Carga',
              numero: '1',
              complemento: null,
              pontoReferencia: null,
              bairro: zona.bairro,
              cidade: zona.cidade,
              uf: zona.uf,
            },
          },
    pagamento:
      combinacao.forma === 'dinheiro'
        ? { forma: 'dinheiro', trocoPara: null }
        : { forma: 'cartao_entrega' },
  };
}
