import type { CardapioPainel } from '../../../../contratos';
import type { UrlsImagens } from '../../../../compartilhado/imagens/gravacao-imagens';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { emOrdemDeNome, noPainel } from '../../dominio/grupo-opcoes';
import { emOrdem } from '../../dominio/ordenacao';
import { emOrdemDoCardapio, produtoNoPainel } from '../../dominio/produto';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';
import type { RepositorioGruposOpcoes } from '../portas/repositorio-grupos-opcoes.porta';
import type { RepositorioProdutos } from '../portas/repositorio-produtos.porta';

/**
 * Cardápio completo da loja da sessão para a tela de gestão (RF08): todas as categorias, ativas e
 * inativas, por `ordem`; os produtos pela ordem da categoria e depois por `ordem`; e os grupos de
 * opções por nome, com quantos produtos da loja usam cada um.
 */
export class ObterCardapioPainel {
  constructor(
    private readonly categorias: RepositorioCategorias,
    private readonly grupos: RepositorioGruposOpcoes,
    private readonly produtos: RepositorioProdutos,
    private readonly urls: UrlsImagens,
  ) {}

  async obter(tenantId: TenantId): Promise<CardapioPainel> {
    const categorias = emOrdem(await this.categorias.listar(tenantId));
    const produtos = await this.produtos.listar(tenantId);
    return {
      categorias,
      produtos: emOrdemDoCardapio(produtos, categorias).map((produto) =>
        produtoNoPainel(produto, this.urls),
      ),
      gruposOpcoes: emOrdemDeNome(await this.grupos.listar(tenantId)).map(
        (grupo) => noPainel(grupo, produtos),
      ),
    };
  }
}
