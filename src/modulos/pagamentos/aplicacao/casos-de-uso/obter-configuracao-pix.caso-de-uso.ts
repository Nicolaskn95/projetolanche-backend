import {
  CONFIGURACAO_PIX_PADRAO,
  type ConfiguracaoPixPlataforma,
} from '../../../../contratos';
import type { ConfiguracaoPixParaCheckout } from '../portas/configuracao-pix-para-checkout.porta';
import type { RepositorioConfiguracaoPix } from '../portas/repositorio-configuracao-pix.porta';

/**
 * Definição de PIX da plataforma (seção 11.40): sem definição gravada vale `CONFIGURACAO_PIX_PADRAO`,
 * o comportamento da etapa 3. Serve ao Super Admin, ao painel do lojista e ao checkout.
 */
export class ObterConfiguracaoPix implements ConfiguracaoPixParaCheckout {
  constructor(private readonly repositorio: RepositorioConfiguracaoPix) {}

  async obter(): Promise<ConfiguracaoPixPlataforma> {
    const gravada = await this.repositorio.obter();
    return gravada === null ? { ...CONFIGURACAO_PIX_PADRAO } : gravada;
  }
}
