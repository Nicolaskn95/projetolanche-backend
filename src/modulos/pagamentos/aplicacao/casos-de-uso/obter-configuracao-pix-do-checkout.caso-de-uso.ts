import type { ConfiguracaoPixParaCheckout } from '../portas/configuracao-pix-para-checkout.porta';
import type { CatalogoProvedoresPix } from '../portas/catalogo-provedores-pix.porta';
import type { ObterConfiguracaoPix } from './obter-configuracao-pix.caso-de-uso';
import type { ConfiguracaoPixDoCheckout } from '../../../lojas/dominio/conexao-pix';

/**
 * A definição de PIX da plataforma para o checkout: a mesma do Super Admin mais `exigeCpfPagador`,
 * lido do adaptador do provedor dela pelo catálogo (RF04, R5-5).
 */
export class ObterConfiguracaoPixDoCheckout implements ConfiguracaoPixParaCheckout {
  constructor(
    private readonly catalogo: CatalogoProvedoresPix,
    private readonly configuracao: ObterConfiguracaoPix,
  ) {}

  async obter(): Promise<ConfiguracaoPixDoCheckout> {
    const configuracao = await this.configuracao.obter();
    return {
      ...configuracao,
      exigeCpfPagador: this.catalogo.obter(configuracao.provedor)
        .exigeCpfPagador,
    };
  }
}
