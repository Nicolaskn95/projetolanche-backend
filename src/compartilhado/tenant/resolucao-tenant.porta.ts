import { fabricaErro } from '../erros/erro-aplicacao';
import type { TenantId } from './tenant-id';

/**
 * Resolução do tenant nas rotas públicas (`/api/publico/lojas/:slug/...`; ARQUITETURA.md,
 * seção 5.3): o slug, já validado por `formatoSlugSchema`, é trocado pelo `_id` da loja.
 * Implementada pelo módulo lojas.
 */
export interface ResolucaoTenant {
  /** Slug sem loja: LOJA_NAO_ENCONTRADA. */
  porSlug(slug: string): Promise<TenantId>;
}

export const RESOLUCAO_TENANT = Symbol('RESOLUCAO_TENANT');

export const lojaNaoEncontrada = fabricaErro(
  'LOJA_NAO_ENCONTRADA',
  'Loja não encontrada.',
);
