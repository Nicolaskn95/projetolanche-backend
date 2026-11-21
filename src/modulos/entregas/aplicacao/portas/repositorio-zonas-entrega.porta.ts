import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LugarNormalizado } from '../../dominio/nome-lugar';
import type { DadosZonaEntrega, ZonaEntrega } from '../../dominio/zona-entrega';

/**
 * Zonas de entrega de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08). Gravar um lugar
 * que outra zona da loja já tem lança ZONA_ENTREGA_DUPLICADA.
 */
export interface RepositorioZonasEntrega {
  /** Todas as zonas da loja, por cidade e depois por bairro normalizados. */
  listar(tenantId: TenantId): Promise<ZonaEntrega[]>;
  inserir(tenantId: TenantId, dados: DadosZonaEntrega): Promise<ZonaEntrega>;
  /** Devolve a zona substituída; `null` se ela não existe nessa loja. */
  substituir(
    tenantId: TenantId,
    zonaId: string,
    dados: DadosZonaEntrega,
  ): Promise<ZonaEntrega | null>;
  /** Devolve a zona excluída; `null` se ela não existe nessa loja. */
  excluir(tenantId: TenantId, zonaId: string): Promise<ZonaEntrega | null>;
  /** A zona da loja nesse lugar; `null` = fora da área de entrega. */
  buscarPorLugar(
    tenantId: TenantId,
    lugar: LugarNormalizado,
  ): Promise<ZonaEntrega | null>;
}

export const REPOSITORIO_ZONAS_ENTREGA = Symbol('REPOSITORIO_ZONAS_ENTREGA');
