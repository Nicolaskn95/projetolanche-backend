import type { ProvedorPix } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { MudancaDeSituacao } from '../../dominio/mudanca-situacao';
import type {
  CobrancaGerada,
  PagamentoConsultado,
  PagamentoPix,
  PagamentoPixNovo,
} from '../../dominio/pagamento-pix';
import type { PagamentoDaNotificacao } from './repositorio-pagamentos.porta';

/** O que a criação do pedido pede ao provedor (seção 11.16, passo 8b). */
export interface PedidoDeCobranca {
  /** Centavos; o total do pedido. */
  readonly valor: number;
  /** Sem dado do cliente (RNF09). */
  readonly descricao: string;
  /** A chave de idempotência do pedido (RNF10). */
  readonly chaveIdempotencia: string;
  /** CPF informado no checkout, só em trânsito até o provedor (S5-11); `null` se não veio. */
  readonly cpfPagador: string | null | undefined;
  /** Nome digitado no checkout (RF04), só em trânsito até o provedor (R5-8): nunca em log nem erro. */
  readonly nomePagador: string;
}

/** O que o job da notificação manda para a fila `webhooks-pix` (seção 11.20). */
export interface NotificacaoDePagamento {
  readonly provedor: ProvedorPix;
  readonly idExterno: string;
}

/** A situação do pagamento no provedor, ou a loja sem credenciais para perguntar (RNF13). */
export type ConsultaNoProvedor =
  | { readonly tipo: 'consultado'; readonly consultado: PagamentoConsultado }
  | { readonly tipo: 'sem_credenciais' };

/** O estorno feito no provedor, ou a loja sem credenciais para pedi-lo (RNF13). */
export type ResultadoEstorno =
  { readonly tipo: 'estornado' } | { readonly tipo: 'sem_credenciais' };

/**
 * Porta oferecida pelo módulo pagamentos ao módulo pedidos (ARQUITETURA-BACKEND.md, seção 2.7). As
 * operações seguintes (confirmação, expiração e estorno) entram nas fatias B24 a B26.
 */
export interface PagamentosPix {
  /**
   * Cria a cobrança no provedor, fora da transação, com as credenciais válidas da loja. Loja sem
   * conexão ou com as credenciais recusadas: PIX_INDISPONIVEL; provedor fora ou lento:
   * PROVEDOR_PIX_INDISPONIVEL.
   */
  gerarCobranca(
    tenantId: TenantId,
    pedido: PedidoDeCobranca,
  ): Promise<CobrancaGerada>;
  /**
   * Dentro da unidade de trabalho: reserva a conexão da loja com a conta da cobrança e grava o
   * pagamento `pendente`. `false`: a loja não tem mais essa conta (desconectou ou trocou de conta
   * depois da cobrança) e nada foi gravado; quem chama desfaz a unidade (seção 11.15).
   */
  registrar(tenantId: TenantId, pagamento: PagamentoPixNovo): Promise<boolean>;
  /** O pagamento do pedido da loja; `null` sem pagamento ou pedido de outra loja (RNF14). */
  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null>;
  /** O pagamento da loja pelo id (job de expiração); `null` se não existe nessa loja (RNF14). */
  buscarPorId(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<PagamentoPix | null>;
  /**
   * Da varredura (seção 11.18), sem `tenantId`: os `pendente` vencidos há mais de 1 minuto em
   * `instante` e os `estorno_pendente`, cada um com a loja dona.
   */
  listarParaVarredura(instante: Date): Promise<PagamentoDaNotificacao[]>;
  /** Do webhook: o pagamento e a loja dele, sem `tenantId` de entrada (seção 11.17, passo 1). */
  buscarPorIdExternoDaNotificacao(
    provedor: ProvedorPix,
    idExterno: string,
  ): Promise<PagamentoDaNotificacao | null>;
  /**
   * Pergunta ao provedor a situação e o valor, com as credenciais válidas da loja. Pelo
   * `provedor` do pagamento, o em que foi criado (E6-11). Loja sem conexão, com as credenciais
   * recusadas ou de outra conta que `idConta` no `provedor` do pagamento (seção 11.15, item 5): `sem_credenciais`, sem repetir. Provedor fora ou lento: lança
   * ProvedorIndisponivel, e o job é repetido (RNF02).
   */
  consultarNoProvedor(
    tenantId: TenantId,
    idExterno: string,
    provedor: ProvedorPix,
    idConta: string,
  ): Promise<ConsultaNoProvedor>;
  /**
   * Estorno integral no provedor, com as credenciais válidas da loja e a chave de idempotência
   * `estorno-<pagamentoId>` (seção 11.19), pelo `provedor` do pagamento. Loja sem conexão, com as
   * credenciais recusadas ou de outra conta que `idConta` no `provedor` do pagamento (seção 11.15,
   * item 5): `sem_credenciais`, sem repetir. Provedor fora: lança ProvedorIndisponivel; estorno recusado:
   * lança EstornoRecusado; nos dois o job é repetido (RNF02).
   */
  estornarNoProvedor(
    tenantId: TenantId,
    pagamentoId: string,
    idExterno: string,
    provedor: ProvedorPix,
    idConta: string,
  ): Promise<ResultadoEstorno>;
  /**
   * Os pagamentos da loja com estorno pedido desde `instante` (em andamento, concluído ou falho),
   * do pedido de estorno mais recente ao mais antigo (seção 11.19, lista "Estornos de hoje").
   */
  listarEstornosDesde(
    tenantId: TenantId,
    instante: Date,
  ): Promise<PagamentoPix[]>;
  /** Mudança condicional de situação; `false` se outra execução mudou antes (RNF10). */
  mudarSituacao(
    tenantId: TenantId,
    pagamentoId: string,
    mudanca: MudancaDeSituacao,
  ): Promise<boolean>;
}

export const PAGAMENTOS_PIX = Symbol('PAGAMENTOS_PIX');
