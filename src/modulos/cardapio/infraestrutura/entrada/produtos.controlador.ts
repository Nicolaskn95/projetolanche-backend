import { Controller, UploadedFile } from '@nestjs/common';

import {
  rotaAtualizarProduto,
  rotaCriarProduto,
  rotaDefinirProdutoEsgotado,
  rotaEnviarFotoProduto,
  rotaExcluirProduto,
  rotaOrdenarProdutos,
  rotaRemoverFotoProduto,
  type DefinirProdutoEsgotadoEntrada,
  type OrdenarEntrada,
  type ParametrosCategoria,
  type ParametrosProduto,
  type Produto,
  type SalvarProdutoEntrada,
} from '../../../../contratos';
import type { ArquivoEnviado } from '../../../../compartilhado/imagens/gravacao-imagens';
import { ReceberImagem } from '../../../../compartilhado/imagens/receber-imagem.decorator';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { GerirProdutos } from '../../aplicacao/casos-de-uso/gerir-produtos.caso-de-uso';
import { TrocarFotoProduto } from '../../aplicacao/casos-de-uso/trocar-foto-produto.caso-de-uso';

/**
 * Rotas de produtos do cardápio do painel (RF08). A loja é sempre a do token de acesso; produto,
 * categoria ou grupo de outra loja respondem o `..._NAO_ENCONTRADO` correspondente.
 */
@Controller()
export class ProdutosControlador {
  constructor(
    private readonly gerir: GerirProdutos,
    private readonly trocarFoto: TrocarFotoProduto,
  ) {}

  @Rota(rotaCriarProduto)
  criar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCriarProduto, 'corpo') entrada: SalvarProdutoEntrada,
  ): Promise<Produto> {
    return this.gerir.criar(tenantId, entrada);
  }

  @Rota(rotaAtualizarProduto)
  atualizar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarProduto, 'parametros')
    { produtoId }: ParametrosProduto,
    @Entrada(rotaAtualizarProduto, 'corpo') entrada: SalvarProdutoEntrada,
  ): Promise<Produto> {
    return this.gerir.atualizar(tenantId, produtoId, entrada);
  }

  @Rota(rotaDefinirProdutoEsgotado)
  definirEsgotado(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaDefinirProdutoEsgotado, 'parametros')
    { produtoId }: ParametrosProduto,
    @Entrada(rotaDefinirProdutoEsgotado, 'corpo')
    entrada: DefinirProdutoEsgotadoEntrada,
  ): Promise<Produto> {
    return this.gerir.definirEsgotado(tenantId, produtoId, entrada);
  }

  @Rota(rotaExcluirProduto)
  excluir(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaExcluirProduto, 'parametros') { produtoId }: ParametrosProduto,
  ): Promise<void> {
    return this.gerir.excluir(tenantId, produtoId);
  }

  @Rota(rotaOrdenarProdutos)
  ordenar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaOrdenarProdutos, 'parametros')
    { categoriaId }: ParametrosCategoria,
    @Entrada(rotaOrdenarProdutos, 'corpo') entrada: OrdenarEntrada,
  ): Promise<void> {
    return this.gerir.ordenar(tenantId, categoriaId, entrada);
  }

  @Rota(rotaEnviarFotoProduto)
  @ReceberImagem(rotaEnviarFotoProduto)
  enviarFoto(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaEnviarFotoProduto, 'parametros')
    { produtoId }: ParametrosProduto,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
  ): Promise<Produto> {
    return this.trocarFoto.enviar(tenantId, produtoId, arquivo);
  }

  @Rota(rotaRemoverFotoProduto)
  removerFoto(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaRemoverFotoProduto, 'parametros')
    { produtoId }: ParametrosProduto,
  ): Promise<void> {
    return this.trocarFoto.remover(tenantId, produtoId);
  }
}
