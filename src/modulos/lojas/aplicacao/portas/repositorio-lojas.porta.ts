import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AlteracoesLoja, Loja, LojaNova } from '../../dominio/loja';

export interface RepositorioLojas {
  /** Grava a loja nova. Slug já usado: erro SLUG_INDISPONIVEL. */
  inserir(loja: LojaNova): Promise<Loja>;
  /** O `_id` da loja é o próprio tenantId. */
  buscarPorId(tenantId: TenantId): Promise<Loja | null>;
  /** Grava as alterações na loja do tenantId e a devolve atualizada; `null` se ela não existe. */
  atualizar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<Loja | null>;
}

export const REPOSITORIO_LOJAS = Symbol('REPOSITORIO_LOJAS');
