import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** Um uso reservado de um cupom por um pedido (ARQUITETURA-BANCO.md, seção 4.15, `usos_cupom`). */
export interface UsoCupom {
  readonly cupomId: string;
  readonly pedidoId: string;
  /** WhatsApp do pedido, só dígitos (RF04). */
  readonly clienteWhatsapp: string;
  /** Cópia da opção do cupom no momento da reserva, para o índice único parcial. */
  readonly umUsoPorCliente: boolean;
}

/** O índice de um uso por cliente barrou a gravação (ARQUITETURA.md, seção 11.29). */
export class UsoDoClienteJaReservado extends Error {}

/** Usos reservados dos cupons de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08). */
export interface RepositorioUsosCupom {
  /** O WhatsApp já tem uso reservado neste cupom, com ou sem a opção ligada na época (seção 4.15). */
  clienteJaUsou(
    tenantId: TenantId,
    cupomId: string,
    clienteWhatsapp: string,
  ): Promise<boolean>;
  /**
   * Grava o uso. O cliente já tem uso deste cupom de um uso por cliente (o índice único parcial
   * barrou um pedido simultâneo): UsoDoClienteJaReservado.
   */
  inserir(tenantId: TenantId, uso: UsoCupom): Promise<void>;
  /** Remove o uso do pedido; `true` só se removeu um. */
  removerDoPedido(tenantId: TenantId, pedidoId: string): Promise<boolean>;
  /** Remove `clienteWhatsapp` dos usos desses pedidos da loja (RNF09); o uso fica. */
  removerWhatsappDosPedidos(
    tenantId: TenantId,
    pedidoIds: readonly string[],
  ): Promise<void>;
  /** Remove todos os usos do cupom (exclusão do cupom, seção 4.16). */
  removerDoCupom(tenantId: TenantId, cupomId: string): Promise<void>;
}

export const REPOSITORIO_USOS_CUPOM = Symbol('REPOSITORIO_USOS_CUPOM');
