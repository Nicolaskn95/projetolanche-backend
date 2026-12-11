export { type ConfiguracaoPixDoCheckout } from '../../../lojas/dominio/conexao-pix';
import type { ConfiguracaoPixDoCheckout } from '../../../lojas/dominio/conexao-pix';

/**
 * Porta oferecida pelo módulo pagamentos a `cardapio` e `pedidos` (exportada pelo PagamentosModule):
 * a definição de PIX da plataforma, lida a cada requisição, sem cache, para que desligar valha na
 * hora (seção 11.40, E6-11 (a)), com `exigeCpfPagador` do adaptador do provedor dela (R5-5).
 */
export interface ConfiguracaoPixParaCheckout {
  obter(): Promise<ConfiguracaoPixDoCheckout>;
}

export const CONFIGURACAO_PIX_PARA_CHECKOUT = Symbol(
  'CONFIGURACAO_PIX_PARA_CHECKOUT',
);
