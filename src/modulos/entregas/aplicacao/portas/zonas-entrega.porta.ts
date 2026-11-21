import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ZonaEntrega } from '../../dominio/zona-entrega';

/**
 * Porta oferecida pelo módulo entregas aos outros módulos (exportada pelo EntregasModule;
 * ARQUITETURA-BACKEND.md, seção 2.6): a zona do endereço de um pedido.
 */
export interface ZonasEntrega {
  /** Normaliza cidade e bairro por dentro (RF11); `null` = bairro fora da área de entrega. */
  buscarPorLugar(
    tenantId: TenantId,
    cidade: string,
    bairro: string,
  ): Promise<ZonaEntrega | null>;
}

export const ZONAS_ENTREGA = Symbol('ZONAS_ENTREGA');
