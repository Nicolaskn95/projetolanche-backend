import type {
  DefinirProdutoEsgotadoEntrada,
  OrdenarEntrada,
  Produto as ProdutoSaida,
  SalvarProdutoEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { conferirCategoria } from '../../dominio/categoria';
import { novaOrdem } from '../../dominio/ordenacao';
import {
  conferirReferencias,
  novoProduto,
  produtoNaoEncontrado,
  produtoNoPainel,
  produtoSalvo,
  type AlteracoesProduto,
  type Produto,
} from '../../dominio/produto';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';
import type { RepositorioGruposOpcoes } from '../portas/repositorio-grupos-opcoes.porta';
import type { RepositorioProdutos } from '../portas/repositorio-produtos.porta';

/** Produto inexistente e produto de outra loja: PRODUTO_NAO_ENCONTRADO. */
function existente(produto: Produto | null): Produto {
  if (produto === null) throw produtoNaoEncontrado();
  return produto;
}

const identificadores = (itens: readonly { readonly id: string }[]) =>
  itens.map(({ id }) => id);

/**
 * Criar, editar, esgotar, excluir e reordenar os produtos da loja da sessão (RF08). Categoria e
 * grupos de outra loja são tratados como inexistentes (ARQUITETURA-BANCO.md, seção 4.16).
 */
export class GerirProdutos {
  constructor(
    private readonly produtos: RepositorioProdutos,
    private readonly categorias: RepositorioCategorias,
    private readonly grupos: RepositorioGruposOpcoes,
  ) {}

  async criar(
    tenantId: TenantId,
    entrada: SalvarProdutoEntrada,
  ): Promise<ProdutoSaida> {
    await this.conferirReferencias(tenantId, entrada);
    const daCategoria = await this.produtos.listarDaCategoria(
      tenantId,
      entrada.categoriaId,
    );
    return produtoNoPainel(
      await this.produtos.inserir(tenantId, novoProduto(entrada, daCategoria)),
    );
  }

  /** Substitui os dados, sem tocar em foto nem `esgotado`; ao mudar de categoria, vai para o fim da nova. */
  async atualizar(
    tenantId: TenantId,
    produtoId: string,
    entrada: SalvarProdutoEntrada,
  ): Promise<ProdutoSaida> {
    const atual = existente(await this.produtos.buscar(tenantId, produtoId));
    await this.conferirReferencias(tenantId, entrada);
    const daCategoria = await this.produtos.listarDaCategoria(
      tenantId,
      entrada.categoriaId,
    );
    return this.alterar(
      tenantId,
      produtoId,
      produtoSalvo(atual, entrada, daCategoria),
    );
  }

  definirEsgotado(
    tenantId: TenantId,
    produtoId: string,
    { esgotado }: DefinirProdutoEsgotadoEntrada,
  ): Promise<ProdutoSaida> {
    return this.alterar(tenantId, produtoId, { esgotado });
  }

  async excluir(tenantId: TenantId, produtoId: string): Promise<void> {
    existente(await this.produtos.excluir(tenantId, produtoId));
  }

  /** `ids` precisa ter exatamente os produtos da categoria; senão ORDEM_INVALIDA, sem gravar nada. */
  async ordenar(
    tenantId: TenantId,
    categoriaId: string,
    { ids }: OrdenarEntrada,
  ): Promise<void> {
    conferirCategoria(
      categoriaId,
      identificadores(await this.categorias.listar(tenantId)),
    );
    const daCategoria = await this.produtos.listarDaCategoria(
      tenantId,
      categoriaId,
    );
    await this.produtos.regravarOrdem(
      tenantId,
      novaOrdem(identificadores(daCategoria), ids),
    );
  }

  private async conferirReferencias(
    tenantId: TenantId,
    entrada: SalvarProdutoEntrada,
  ): Promise<void> {
    conferirReferencias(
      entrada,
      identificadores(await this.categorias.listar(tenantId)),
      identificadores(await this.grupos.listar(tenantId)),
    );
  }

  private async alterar(
    tenantId: TenantId,
    produtoId: string,
    alteracoes: AlteracoesProduto,
  ): Promise<ProdutoSaida> {
    return produtoNoPainel(
      existente(await this.produtos.atualizar(tenantId, produtoId, alteracoes)),
    );
  }
}
