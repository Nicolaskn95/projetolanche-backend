import type {
  OrdenarEntrada,
  SalvarCategoriaEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  categoriaNaoEncontrada,
  novaCategoria,
  type AlteracoesCategoria,
  type Categoria,
} from '../../dominio/categoria';
import { novaOrdem } from '../../dominio/ordenacao';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';

/**
 * Criar, editar, pausar, excluir e reordenar as categorias da loja da sessão (RF08).
 * Categoria de outra loja é tratada como inexistente: CATEGORIA_NAO_ENCONTRADA.
 */
export class GerirCategorias {
  constructor(private readonly repositorio: RepositorioCategorias) {}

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

  /** A recusa da categoria com produtos (CATEGORIA_COM_PRODUTOS) entra com os produtos, na B9. */
  async excluir(tenantId: TenantId, categoriaId: string): Promise<void> {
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
