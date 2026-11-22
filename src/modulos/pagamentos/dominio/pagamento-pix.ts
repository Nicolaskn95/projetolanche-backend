import type { ProvedorPix, SituacaoPagamentoPix } from '../../../contratos';

/** A cobrança criada no provedor, com a conta do lojista que a recebeu (seção 11.16, passo 8b). */
export interface CobrancaGerada {
  readonly provedor: ProvedorPix;
  /** Conta das credenciais usadas na cobrança (seção 11.15, "Corrida com a criação do pedido PIX"). */
  readonly idConta: string;
  readonly idExterno: string;
  readonly copiaECola: string;
  /** O fim da validade do pedido (o nosso, não o do provedor). */
  readonly expiraEm: Date;
}

/** Pagamento a gravar junto com o pedido (ARQUITETURA-BANCO.md, seção 4.11). */
export interface PagamentoPixNovo extends CobrancaGerada {
  readonly pedidoId: string;
  /** Centavos; igual ao total do pedido. */
  readonly valor: number;
}

/** Pagamento gravado. */
export interface PagamentoPix extends PagamentoPixNovo {
  readonly id: string;
  readonly situacao: SituacaoPagamentoPix;
}

/** O que o provedor diz do pagamento (porta `ProvedorPix.consultarPagamento`). */
export type SituacaoNoProvedor =
  'pendente' | 'aprovado' | 'estornado' | 'outra';

export interface PagamentoConsultado {
  readonly situacao: SituacaoNoProvedor;
  /** Centavos inteiros. */
  readonly valor: number;
}

/** As situações de um pagamento cujo estorno foi pedido: a lista "Estornos de hoje" (seção 11.19, RF26). */
export const SITUACOES_DE_ESTORNO: readonly SituacaoPagamentoPix[] = [
  'estorno_pendente',
  'estornado',
  'estorno_falhou',
];

/** Todo pagamento nasce aguardando o PIX do cliente (seção 11.16, passo 9). */
export const SITUACAO_INICIAL_PAGAMENTO: SituacaoPagamentoPix = 'pendente';
