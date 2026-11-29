import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * O e-mail do lojista da loja, pagador da mensalidade no Mercado Pago (seção 11.36). Dado pessoal:
 * nunca em log (RNF13).
 */
export interface EmailLojista {
  /** `null` se a loja não tem lojista. */
  obter(tenantId: TenantId): Promise<string | null>;
}

export const EMAIL_LOJISTA = Symbol('EMAIL_LOJISTA');
