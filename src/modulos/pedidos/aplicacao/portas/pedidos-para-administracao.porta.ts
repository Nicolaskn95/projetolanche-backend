/**
 * Porta oferecida pelo módulo pedidos ao módulo administracao (ARQUITETURA-BACKEND.md, seção 2.10).
 * Consulta sem `tenantId`, só do Super Admin (seção 2.2).
 */
export interface PedidosParaAdministracao {
  /** Todos os pedidos gravados, de todas as lojas e em qualquer status, contados na hora (B53, RF34). */
  contarTodosDaPlataforma(): Promise<number>;
}

export const PEDIDOS_PARA_ADMINISTRACAO = Symbol('PEDIDOS_PARA_ADMINISTRACAO');
