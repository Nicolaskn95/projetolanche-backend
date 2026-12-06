import type { StatusPedido } from '../../../../contratos';
import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { FiltroKanban } from '../../dominio/kanban';
import type { TotalDeEntregas } from '../../dominio/contagem-entregas';
import type { SomaDoDia } from '../../dominio/faturamento';
import type { MudancaDeStatus } from '../../dominio/mudanca-status';
import type { Pedido, PedidoNovo } from '../../dominio/pedido';

/**
 * A chave de idempotência já foi usada na loja por outro pedido (índice único
 * `{ tenantId, chaveIdempotencia }`): quem chama lê o pedido gravado pela chave (RNF10).
 */
export class ChaveIdempotenciaJaUsada extends Error {
  constructor() {
    super('Chave de idempotência já usada nesta loja.');
    this.name = 'ChaveIdempotenciaJaUsada';
  }
}

/**
 * Um dos identificadores únicos do pedido na loja: a chave de idempotência da criação (RNF10) ou o
 * token da página de acompanhamento (RF17).
 */
export type ChavePedido =
  | { readonly chaveIdempotencia: string }
  | { readonly tokenAcompanhamento: string };

/** Pedido `novo` com o prazo de aceite vencido, achado pela varredura (RF37, seção 5.7). */
export interface PedidoComAceiteVencido {
  readonly tenantId: TenantId;
  readonly pedidoId: string;
  readonly numero: number;
  readonly limiteAceiteEm: Date;
}

export interface RepositorioPedidos {
  /** O pedido da loja com a chave; `null` se nenhum pedido da loja a tiver. */
  buscarPorChave(
    tenantId: TenantId,
    chave: ChavePedido,
  ): Promise<Pedido | null>;
  /** O pedido da loja com o id; `null` se não existir nela (pedido de outra loja, RNF14). */
  buscar(tenantId: TenantId, pedidoId: string): Promise<Pedido | null>;
  /** Os pedidos da loja que o filtro do Kanban aceita, por `criadoEm` crescente (seção 11.11). */
  listarKanban(tenantId: TenantId, filtro: FiltroKanban): Promise<Pedido[]>;
  /** Os pedidos da loja com esses ids, em qualquer ordem; id de outra loja não vem (RNF14). */
  listarPorIds(tenantId: TenantId, ids: readonly string[]): Promise<Pedido[]>;
  /**
   * Até `limite` pedidos do cliente na loja, em qualquer status, do mais recente para o mais antigo
   * (`criadoEm` e `_id` decrescentes), os que vêm depois da posição (a primeira página com `null`).
   */
  listarPorCliente(
    tenantId: TenantId,
    clienteId: string,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Pedido[]>;
  /** Os status dos pedidos do cliente na loja, um por pedido; vazio sem pedidos (RNF09, E7-3 a). */
  statusDoCliente(
    tenantId: TenantId,
    clienteId: string,
  ): Promise<StatusPedido[]>;
  /**
   * Exclusão dos dados do cliente (RNF09, E7-2 a): nos pedidos do cliente na loja, `cliente.nome`,
   * `cliente.whatsapp`, `endereco` e `itens[].observacao` viram `null`. Devolve os ids desses pedidos.
   */
  anonimizarDoCliente(tenantId: TenantId, clienteId: string): Promise<string[]>;
  /** Grava o pedido na loja. Chave já usada na loja: ChaveIdempotenciaJaUsada. */
  inserir(tenantId: TenantId, pedido: PedidoNovo): Promise<Pedido>;
  /**
   * Varredura do cancelamento automático (RF37): os pedidos `novo` com `limiteAceiteEm` até `agora`,
   * de todas as lojas, como a varredura de pagamentos. Cada um leva o `tenantId` do próprio pedido,
   * que o job usa em tudo dali em diante (RNF08).
   */
  listarComAceiteVencido(agora: Date): Promise<PedidoComAceiteVencido[]>;
  /**
   * Os pedidos da loja cancelados por falta de resposta (`origemCancelamento: 'falta_resposta'`)
   * com `canceladoEm` desde `desde`, do mais recente ao mais antigo (RF38, seção 11.19).
   */
  listarCanceladosAutomaticamenteDesde(
    tenantId: TenantId,
    desde: Date,
  ): Promise<Pedido[]>;
  /**
   * Grava a mudança só se o pedido da loja ainda estiver em `mudanca.de` (atualização condicional,
   * ARQUITETURA.md, seção 11.11, passo 3) e, quando `mudanca.limiteAceiteAte` vier, com
   * `limiteAceiteEm` até ele (seção 5.7). `false`: alguém mudou o pedido depois da leitura.
   */
  mudarStatus(
    tenantId: TenantId,
    pedidoId: string,
    mudanca: MudancaDeStatus,
  ): Promise<boolean>;
  /**
   * Por entregador, os pedidos da loja com entregador atribuído que chegaram a `concluido` com
   * `concluidoEm` em `[inicioUtc, fimExclusivoUtc)` (RF28, E4-5 a). Só quem tem entrega aparece.
   */
  contarConcluidosPorEntregador(
    tenantId: TenantId,
    inicioUtc: Date,
    fimExclusivoUtc: Date,
  ): Promise<TotalDeEntregas[]>;

  /**
   * Por dia civil (fuso `FUSO_HORARIO_PADRAO`), soma de `total` e de `taxaEntrega` e quantidade dos pedidos da
   * loja `concluido` com `concluidoEm` em `[inicio, fim)` (RF13, E5-2 a E5-3). Dias sem pedido não aparecem.
   */
  somarConcluidosPorDia(
    tenantId: TenantId,
    inicio: Date,
    fim: Date,
  ): Promise<SomaDoDia[]>;
}

export const REPOSITORIO_PEDIDOS = Symbol('REPOSITORIO_PEDIDOS');
