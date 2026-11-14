import { idSchema } from '../../contratos';

/**
 * Identificador da loja dentro da aplicação (ARQUITETURA.md, seção 5.3). É o `_id` da loja em
 * texto, mas com tipo próprio, para que um texto qualquer não passe por `tenantId`.
 */
export type TenantId = string & { readonly __marca: 'TenantId' };

/** Só para valores já confiáveis: o `_id` vindo do banco ou o `tenantId` de um token validado. */
export function tenantIdDe(texto: string | null | undefined): TenantId {
  const resultado = idSchema.safeParse(texto);
  if (!resultado.success) {
    throw new Error(`tenantId inválido: "${texto}"`);
  }
  return resultado.data as TenantId;
}
