import {
  lojaNaoEncontrada,
  type ResolucaoTenant,
} from '../../src/compartilhado/tenant/resolucao-tenant.porta';
import {
  tenantIdDe,
  type TenantId,
} from '../../src/compartilhado/tenant/tenant-id';

/** Slug → loja em memória; slug sem loja lança LOJA_NAO_ENCONTRADA, como o módulo lojas. */
export class ResolucaoTenantMemoria implements ResolucaoTenant {
  private readonly lojas = new Map<string, TenantId>();

  cadastrar(slug: string, id: string): TenantId {
    const tenantId = tenantIdDe(id);
    this.lojas.set(slug, tenantId);
    return tenantId;
  }

  porSlug(slug: string): Promise<TenantId> {
    const tenantId = this.lojas.get(slug);
    return tenantId === undefined
      ? Promise.reject(lojaNaoEncontrada())
      : Promise.resolve(tenantId);
  }
}
