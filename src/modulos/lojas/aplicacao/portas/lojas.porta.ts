import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { DadosLojaNova } from '../../dominio/loja';

/** O que outro módulo precisa saber de uma loja: o tenantId, o nome e o slug. */
export interface ResumoLoja {
  readonly id: TenantId;
  readonly nome: string;
  readonly slug: string;
}

/** A loja recém-criada, com o instante do cadastro de que o teste grátis depende (RF32). */
export interface LojaCriada extends ResumoLoja {
  readonly criadoEm: Date;
}

/**
 * Porta oferecida pelo módulo lojas aos outros módulos (exportada pelo LojasModule).
 * Ex: o cadastro do módulo autenticacao cria a loja por ela, dentro da sua transação.
 */
export interface Lojas {
  /** Cria a loja com os padrões da loja nova. Slug já usado: erro SLUG_INDISPONIVEL. */
  criar(dados: DadosLojaNova): Promise<LojaCriada>;
  obterResumo(tenantId: TenantId): Promise<ResumoLoja | null>;
}

export const LOJAS = Symbol('LOJAS');
