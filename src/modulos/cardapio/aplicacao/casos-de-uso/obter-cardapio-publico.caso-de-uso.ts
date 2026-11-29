import type { CardapioPublico } from '../../../../contratos';
import type { UrlsImagens } from '../../../../compartilhado/imagens/gravacao-imagens';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { LojasPublicas } from '../../../lojas/aplicacao/portas/lojas-publicas.porta';
import type { ConfiguracaoPixParaCheckout } from '../../../pagamentos/aplicacao/portas/configuracao-pix-para-checkout.porta';
import { categoriasPublicas } from '../../dominio/cardapio-publico';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';
import type { RepositorioGruposOpcoes } from '../portas/repositorio-grupos-opcoes.porta';
import type { RepositorioProdutos } from '../portas/repositorio-produtos.porta';

/**
 * Cardápio do cliente final (RF01, RF02): o tenant vem só do slug (seção 5.3), então a resposta
 * traz apenas a loja do slug e o cardápio dela. Sem cache: cada chamada lê o estado atual (RF08),
 * inclusive a definição de PIX da plataforma (`pixDisponivel`, seção 11.40).
 */
export class ObterCardapioPublico {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly lojas: LojasPublicas,
    private readonly categorias: RepositorioCategorias,
    private readonly grupos: RepositorioGruposOpcoes,
    private readonly produtos: RepositorioProdutos,
    private readonly urls: UrlsImagens,
    private readonly configuracaoPix: ConfiguracaoPixParaCheckout,
  ) {}

  async obter(slug: string): Promise<CardapioPublico> {
    const tenantId = await this.resolucao.porSlug(slug);
    return {
      loja: await this.lojas.obter(
        tenantId,
        await this.configuracaoPix.obter(),
      ),
      categorias: categoriasPublicas(
        await this.categorias.listar(tenantId),
        await this.produtos.listar(tenantId),
        await this.grupos.listar(tenantId),
        this.urls,
      ),
    };
  }
}
