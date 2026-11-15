import { Controller } from '@nestjs/common';

import {
  rotaAtualizarCategoria,
  rotaCriarCategoria,
  rotaDefinirCategoriaAtiva,
  rotaExcluirCategoria,
  rotaOrdenarCategorias,
  type Categoria,
  type DefinirCategoriaAtivaEntrada,
  type OrdenarEntrada,
  type ParametrosCategoria,
  type SalvarCategoriaEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { GerirCategorias } from '../../aplicacao/casos-de-uso/gerir-categorias.caso-de-uso';

/**
 * Rotas de categorias do cardápio do painel (RF08). A loja é sempre a do token de acesso;
 * categoria de outra loja responde CATEGORIA_NAO_ENCONTRADA.
 */
@Controller()
export class CategoriasControlador {
  constructor(private readonly gerir: GerirCategorias) {}

  @Rota(rotaCriarCategoria)
  criar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCriarCategoria, 'corpo') entrada: SalvarCategoriaEntrada,
  ): Promise<Categoria> {
    return this.gerir.criar(tenantId, entrada);
  }

  @Rota(rotaAtualizarCategoria)
  atualizar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarCategoria, 'parametros')
    { categoriaId }: ParametrosCategoria,
    @Entrada(rotaAtualizarCategoria, 'corpo') entrada: SalvarCategoriaEntrada,
  ): Promise<Categoria> {
    return this.gerir.alterar(tenantId, categoriaId, entrada);
  }

  @Rota(rotaDefinirCategoriaAtiva)
  definirAtiva(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaDefinirCategoriaAtiva, 'parametros')
    { categoriaId }: ParametrosCategoria,
    @Entrada(rotaDefinirCategoriaAtiva, 'corpo')
    entrada: DefinirCategoriaAtivaEntrada,
  ): Promise<Categoria> {
    return this.gerir.alterar(tenantId, categoriaId, entrada);
  }

  @Rota(rotaExcluirCategoria)
  excluir(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaExcluirCategoria, 'parametros')
    { categoriaId }: ParametrosCategoria,
  ): Promise<void> {
    return this.gerir.excluir(tenantId, categoriaId);
  }

  @Rota(rotaOrdenarCategorias)
  ordenar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaOrdenarCategorias, 'corpo') entrada: OrdenarEntrada,
  ): Promise<void> {
    return this.gerir.ordenar(tenantId, entrada);
  }
}
