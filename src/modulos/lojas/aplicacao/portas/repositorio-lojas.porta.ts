import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AlteracoesLoja, Loja, LojaNova } from '../../dominio/loja';
import type { ConexaoPixLoja } from './conexao-pix-loja.porta';

/** Inclui a conexão PIX (porta ConexaoPixLoja): o mesmo repositório serve ao módulo pagamentos. */
export interface RepositorioLojas extends ConexaoPixLoja {
  /** Grava a loja nova. Slug já usado: erro SLUG_INDISPONIVEL. */
  inserir(loja: LojaNova): Promise<Loja>;
  /** O `_id` da loja é o próprio tenantId. */
  buscarPorId(tenantId: TenantId): Promise<Loja | null>;
  /** Sem tenantId: é a resolução do tenant pelo slug, no cardápio público (seção 5.3). */
  buscarPorSlug(slug: string): Promise<Loja | null>;
  /** Grava as alterações na loja do tenantId e a devolve atualizada; `null` se ela não existe. */
  atualizar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<Loja | null>;
  /**
   * Grava a chave do logo (ou `null`) em uma única operação e devolve a loja como estava antes,
   * para quem chama remover o arquivo anterior; `null` se a loja não existe.
   */
  substituirLogo(
    tenantId: TenantId,
    logoChave: string | null,
  ): Promise<Loja | null>;
  /** Como `substituirLogo`, para a chave da foto de capa (RF36). */
  substituirCapa(
    tenantId: TenantId,
    capaChave: string | null,
  ): Promise<Loja | null>;
}

export const REPOSITORIO_LOJAS = Symbol('REPOSITORIO_LOJAS');
