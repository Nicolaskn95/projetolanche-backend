import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Loja } from '../../dominio/loja';

/**
 * O que a criação e a confirmação do pedido precisam da loja, no instante do relógio. O nome vai na
 * descrição da cobrança PIX (seção 11.16, passo 8b); o nome e o slug, no texto e no link das
 * mensagens de status (seção 11.24).
 */
export interface LojaParaPedido extends Pick<
  Loja,
  | 'nome'
  | 'slug'
  | 'pedidoMinimo'
  | 'tempoEstimadoEntregaMinutos'
  | 'tempoEstimadoRetiradaMinutos'
> {
  /** Mensagem de LOJA_INDISPONIVEL (RF20, RF24, E2-9); `null` quando a loja recebe pedidos. */
  readonly indisponibilidade: string | null;
  /** A loja está com o provedor PIX conectado (RF06, RF29). */
  readonly pixDisponivel: boolean;
}

/**
 * Porta oferecida pelo módulo lojas ao módulo pedidos (exportada pelo LojasModule;
 * ARQUITETURA-BACKEND.md, seção 2.6).
 */
export interface LojasParaPedido {
  /** Loja inexistente: LOJA_NAO_ENCONTRADA. */
  obter(tenantId: TenantId): Promise<LojaParaPedido>;
}

export const LOJAS_PARA_PEDIDO = Symbol('LOJAS_PARA_PEDIDO');
