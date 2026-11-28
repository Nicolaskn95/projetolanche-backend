import type { DadosPlano, Plano } from '../../dominio/plano';

/**
 * Planos da plataforma (RF31). A coleção não tem `tenantId` (RNF01, seção 6): o acesso é só do Super
 * Admin, e o lojista lê os planos ativos por outra fatia.
 */
export interface RepositorioPlanos {
  /** Todos os planos, ativos e inativos, na ordem de cadastro (`criadoEm`, depois `_id`). */
  listar(): Promise<Plano[]>;
  /** Grava o plano novo, ativo. */
  inserir(dados: DadosPlano): Promise<Plano>;
  /** `null` se o plano não existe. */
  obterPorId(planoId: string): Promise<Plano | null>;
  /** Troca nome e valor, mantendo `ativo`; `null` se o plano não existe. */
  atualizar(planoId: string, dados: DadosPlano): Promise<Plano | null>;
  /** Devolve o plano alterado; `null` se ele não existe. */
  alterarAtivo(planoId: string, ativo: boolean): Promise<Plano | null>;
}

export const REPOSITORIO_PLANOS = Symbol('REPOSITORIO_PLANOS');
