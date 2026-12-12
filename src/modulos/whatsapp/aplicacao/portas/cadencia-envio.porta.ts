import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Horário de cada envio da loja (RNF04): as mensagens de uma loja saem espaçadas, com intervalo
 * sorteado, e uma loja nunca espera pela outra.
 */
export interface CadenciaEnvio {
  /** Reserva o próximo horário livre da loja e o devolve: agora ou no futuro. */
  reservar(tenantId: TenantId): Promise<Date>;
}

export const CADENCIA_ENVIO = Symbol('CADENCIA_ENVIO');
