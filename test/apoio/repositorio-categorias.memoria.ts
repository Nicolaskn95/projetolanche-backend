import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioCategorias } from '../../src/modulos/cardapio/aplicacao/portas/repositorio-categorias.porta';
import type {
  AlteracoesCategoria,
  Categoria,
  CategoriaNova,
} from '../../src/modulos/cardapio/dominio/categoria';
import type { PosicaoItem } from '../../src/modulos/cardapio/dominio/ordenacao';
import { proximoId } from './ids';

interface Registro {
  readonly tenantId: TenantId;
  categoria: Categoria;
}

/**
 * Repositório de categorias em memória. Guarda na ordem de inserção, não na de `ordem`, como o
 * MongoDB sem `sort`: quem precisa da ordem a aplica.
 */
export class RepositorioCategoriasMemoria implements RepositorioCategorias {
  registros: Registro[] = [];

  listar(tenantId: TenantId): Promise<Categoria[]> {
    return Promise.resolve(this.daLoja(tenantId).map((r) => r.categoria));
  }

  inserir(tenantId: TenantId, nova: CategoriaNova): Promise<Categoria> {
    const categoria = { ...nova, id: proximoId() };
    this.registros.push({ tenantId, categoria });
    return Promise.resolve(categoria);
  }

  atualizar(
    tenantId: TenantId,
    categoriaId: string,
    alteracoes: AlteracoesCategoria,
  ): Promise<Categoria | null> {
    return Promise.resolve(this.alterar(tenantId, categoriaId, alteracoes));
  }

  excluir(tenantId: TenantId, categoriaId: string): Promise<Categoria | null> {
    const registro = this.buscar(tenantId, categoriaId);
    this.registros = this.registros.filter((r) => r !== registro);
    return Promise.resolve(registro?.categoria ?? null);
  }

  regravarOrdem(
    tenantId: TenantId,
    posicoes: readonly PosicaoItem[],
  ): Promise<void> {
    for (const { id, ordem } of posicoes) {
      this.alterar(tenantId, id, { ordem });
    }
    return Promise.resolve();
  }

  private alterar(
    tenantId: TenantId,
    categoriaId: string,
    alteracoes: Partial<CategoriaNova>,
  ): Categoria | null {
    const registro = this.buscar(tenantId, categoriaId);
    if (registro === undefined) return null;
    registro.categoria = { ...registro.categoria, ...alteracoes };
    return registro.categoria;
  }

  private daLoja(tenantId: TenantId): Registro[] {
    return this.registros.filter((r) => r.tenantId === tenantId);
  }

  private buscar(tenantId: TenantId, categoriaId: string) {
    return this.daLoja(tenantId).find((r) => r.categoria.id === categoriaId);
  }
}
