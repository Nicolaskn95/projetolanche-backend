import type { LojaPublica } from '../../../../contratos';
import type { ConfiguracaoPixDoCheckout } from '../../dominio/conexao-pix';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Porta oferecida pelo módulo lojas ao cardápio público (exportada pelo LojasModule): os dados
 * da loja que o cliente final vê, com `aberta` (RF23) e a disponibilidade para pedidos (RF20)
 * calculadas no instante atual, mais o pedido mínimo e os tempos estimados (RF25).
 */
export interface LojasPublicas {
  /**
   * Loja inexistente: LOJA_NAO_ENCONTRADA. `pixDisponivel` vem da definição de PIX da plataforma,
   * lida por quem chama (seção 11.40).
   */
  obter(
    tenantId: TenantId,
    configuracaoPix: ConfiguracaoPixDoCheckout,
  ): Promise<LojaPublica>;
}

export const LOJAS_PUBLICAS = Symbol('LOJAS_PUBLICAS');
