import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** O dono de uma loja, como o Super Admin o vê (RF14). Dado pessoal: nunca em log (RNF13). */
export interface LojistaDaLoja {
  readonly tenantId: TenantId;
  readonly nome: string;
  readonly email: string;
}

/**
 * Porta oferecida pelo módulo autenticacao ao módulo administracao (ARQUITETURA-BACKEND.md,
 * seção 2.10). Sem uma consulta por loja.
 */
export interface LojistasDaLojaConsulta {
  /** Os usuários `lojista` das lojas, numa consulta só (consulta do Super Admin, seção 4.3). */
  listarPorLojas(tenantIds: readonly TenantId[]): Promise<LojistaDaLoja[]>;
}

export const LOJISTAS_DA_LOJA = Symbol('LOJISTAS_DA_LOJA');
