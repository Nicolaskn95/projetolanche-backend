import type { Produto as ProdutoSaida } from '../../../../contratos';
import type {
  ArquivoEnviado,
  ChaveDaImagem,
  GravacaoImagens,
} from '../../../../compartilhado/imagens/gravacao-imagens';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  existente,
  pastaFoto,
  produtoNoPainel,
  type Produto,
} from '../../dominio/produto';
import type { RepositorioProdutos } from '../portas/repositorio-produtos.porta';

/**
 * Foto do produto da loja da sessão (RF08, RNF17). Cada envio grava em chave nova e remove o
 * arquivo anterior (GravacaoImagens.enviar). Produto de outra loja: PRODUTO_NAO_ENCONTRADO.
 */
export class TrocarFotoProduto {
  constructor(
    private readonly produtos: RepositorioProdutos,
    private readonly imagens: GravacaoImagens,
  ) {}

  /** Arquivo recusado não muda nada; produto inexistente não fica com arquivo gravado. */
  async enviar(
    tenantId: TenantId,
    produtoId: string,
    arquivo: ArquivoEnviado | undefined,
  ): Promise<ProdutoSaida> {
    const { anterior, chave } = await this.imagens.enviar(
      arquivo,
      pastaFoto(tenantId, produtoId),
      this.fotoDo(tenantId, produtoId),
    );
    return produtoNoPainel({ ...anterior, fotoChave: chave }, this.imagens);
  }

  /** Produto sem foto: termina sem erro. */
  remover(tenantId: TenantId, produtoId: string): Promise<void> {
    return this.imagens.retirar(this.fotoDo(tenantId, produtoId));
  }

  private fotoDo(
    tenantId: TenantId,
    produtoId: string,
  ): ChaveDaImagem<Produto> {
    return {
      trocar: async (fotoChave) =>
        existente(
          await this.produtos.substituirFoto(tenantId, produtoId, fotoChave),
        ),
      de: (produto) => produto.fotoChave,
    };
  }
}
