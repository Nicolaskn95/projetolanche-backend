import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Assinatura } from '../../dominio/assinatura';

/**
 * Porta exportada pelo módulo assinaturas ao módulo autenticacao: o cadastro grava a assinatura em
 * teste dentro da transação que cria a loja e o usuário (RF32; seção 2.10 do back-end).
 */
export interface AssinaturasParaCadastro {
  /**
   * Grava a assinatura em teste da loja se ela ainda não tem uma; devolve `true` se criou. Rodar
   * de novo, ou duas vezes ao mesmo tempo, não cria uma segunda (RNF10).
   */
  criarEmTeste(tenantId: TenantId, lojaCriadaEm: Date): Promise<boolean>;
}

/** Assinaturas das lojas (coleção `assinaturas`, seção 4.14): uma por `tenantId`. */
export interface RepositorioAssinaturas extends AssinaturasParaCadastro {
  /** A assinatura da loja; a em teste, se a loja ainda não tinha (loja anterior à etapa 6). */
  obterOuCriar(tenantId: TenantId, lojaCriadaEm: Date): Promise<Assinatura>;
  /**
   * As assinaturas gravadas das lojas, numa consulta só; a loja sem assinatura não aparece. Só para
   * a lista do Super Admin (seção 4.14).
   */
  listarPorLojas(tenantIds: readonly TenantId[]): Promise<Assinatura[]>;
}

export const REPOSITORIO_ASSINATURAS = Symbol('REPOSITORIO_ASSINATURAS');
export const ASSINATURAS_PARA_CADASTRO = Symbol('ASSINATURAS_PARA_CADASTRO');
