import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { DadosGrupoOpcoes, GrupoOpcoes } from '../../dominio/grupo-opcoes';

/**
 * Grupos de opções de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08); os que devolvem
 * `null` deixam a decisão de "não encontrado" para o caso de uso.
 */
export interface RepositorioGruposOpcoes {
  /** Todos os grupos da loja, sem ordem garantida. */
  listar(tenantId: TenantId): Promise<GrupoOpcoes[]>;
  /** Os grupos da loja entre os identificadores, sem ordem garantida. */
  listarPorIds(
    tenantId: TenantId,
    ids: readonly string[],
  ): Promise<GrupoOpcoes[]>;
  /** `null` se o grupo não existe nessa loja. */
  buscar(tenantId: TenantId, grupoId: string): Promise<GrupoOpcoes | null>;
  /** Opção sem `id` ganha identificador novo. */
  inserir(tenantId: TenantId, dados: DadosGrupoOpcoes): Promise<GrupoOpcoes>;
  /** Substitui dados e opções; opção sem `id` ganha identificador novo. `null` se o grupo não existe nessa loja. */
  substituir(
    tenantId: TenantId,
    grupoId: string,
    dados: DadosGrupoOpcoes,
  ): Promise<GrupoOpcoes | null>;
  /** Altera só `esgotada` da opção, sem regravar as outras. `null` se o grupo ou a opção não existem nessa loja. */
  definirOpcaoEsgotada(
    tenantId: TenantId,
    grupoId: string,
    opcaoId: string,
    esgotada: boolean,
  ): Promise<GrupoOpcoes | null>;
  /** Devolve o grupo excluído; `null` se ele não existe nessa loja. */
  excluir(tenantId: TenantId, grupoId: string): Promise<GrupoOpcoes | null>;
}

export const REPOSITORIO_GRUPOS_OPCOES = Symbol('REPOSITORIO_GRUPOS_OPCOES');
