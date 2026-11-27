import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { DadosEntregador, Entregador } from '../../dominio/entregador';

/** Entregadores de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08). */
export interface RepositorioEntregadores {
  /** Todos os entregadores da loja, ativos e inativos, na ordem de cadastro. */
  listar(tenantId: TenantId): Promise<Entregador[]>;
  /** Grava o entregador novo, ativo. */
  inserir(tenantId: TenantId, dados: DadosEntregador): Promise<Entregador>;
  /** `null` se o entregador não existe nessa loja. */
  buscar(tenantId: TenantId, entregadorId: string): Promise<Entregador | null>;
  /** Devolve o entregador alterado; `null` se ele não existe nessa loja. */
  alterarAtivo(
    tenantId: TenantId,
    entregadorId: string,
    ativo: boolean,
  ): Promise<Entregador | null>;
  /** Troca nome e whatsapp, mantendo `ativo`; `null` se o entregador não existe nessa loja. */
  atualizar(
    tenantId: TenantId,
    entregadorId: string,
    dados: DadosEntregador,
  ): Promise<Entregador | null>;
}

export const REPOSITORIO_ENTREGADORES = Symbol('REPOSITORIO_ENTREGADORES');
