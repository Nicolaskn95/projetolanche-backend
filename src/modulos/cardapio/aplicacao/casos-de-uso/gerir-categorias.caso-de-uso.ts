import type {
  OrdenarEntrada,
  SalvarCategoriaEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  categoriaComProdutos,
  categoriaNaoEncontrada,
  novaCategoria,
  type AlteracoesCategoria,
  type Categoria,
} from '../../dominio/categoria';
import { novaOrdem } from '../../dominio/ordenacao';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';
import type { RepositorioProdutos } from '../portas/repositorio-produtos.porta';

/**
 * Criar, editar, pausar, excluir e reordenar as categorias da loja da sessão (RF08).
 * Categoria de outra loja é tratada como inexistente: CATEGORIA_NAO_ENCONTRADA.
 */
export class GerirCategorias {
  constructor(
    private readonly repositorio: RepositorioCategorias,
    private readonly produtos: RepositorioProdutos,
  ) {}

  async criar(
    tenantId: TenantId,
    { nome }: SalvarCategoriaEntrada,
  ): Promise<Categoria> {
    const existentes = await this.repositorio.listar(tenantId);
    return this.repositorio.inserir(tenantId, novaCategoria(nome, existentes));
  }

  /** Troca o nome (edição) ou `ativa` (pausa) e devolve a categoria inteira. */
  async alterar(
    tenantId: TenantId,
    categoriaId: string,
    alteracoes: AlteracoesCategoria,
  ): Promise<Categoria> {
    const alterada = await this.repositorio.atualizar(
      tenantId,
      categoriaId,
      alteracoes,
    );
    if (alterada === null) throw categoriaNaoEncontrada();
    return alterada;
  }

  /** Categoria com produtos não é excluída: CATEGORIA_COM_PRODUTOS (ARQUITETURA.md, seção 12.1). */
  async excluir(tenantId: TenantId, categoriaId: string): Promise<void> {
    const produtos = await this.produtos.listarDaCategoria(
      tenantId,
      categoriaId,
    );
    if (produtos.length > 0) throw categoriaComProdutos();
    if ((await this.repositorio.excluir(tenantId, categoriaId)) === null) {
      throw categoriaNaoEncontrada();
    }
  }

  /** `ids` precisa ter exatamente as categorias da loja; senão ORDEM_INVALIDA, sem gravar nada. */
  async ordenar(tenantId: TenantId, { ids }: OrdenarEntrada): Promise<void> {
    const existentes = await this.repositorio.listar(tenantId);
    await this.repositorio.regravarOrdem(
      tenantId,
      novaOrdem(
        existentes.map(({ id }) => id),
        ids,
      ),
    );
  }
}
