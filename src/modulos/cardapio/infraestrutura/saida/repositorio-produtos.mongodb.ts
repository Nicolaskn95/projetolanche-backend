import type { HydratedDocument } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';

import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioProdutos } from '../../aplicacao/portas/repositorio-produtos.porta';
import type { Produto, ProdutoNovo } from '../../dominio/produto';
import type { DocumentoProduto } from './produtos.esquema';
import { RepositorioOrdenadoDaLoja } from './repositorio-ordenado.mongodb';

function paraProduto(documento: HydratedDocument<DocumentoProduto>): Produto {
  const {
    _id,
    categoriaId,
    nome,
    descricao,
    preco,
    esgotado,
    ordem,
    gruposOpcoesIds,
    fotoChave,
  } = documento.toObject({ flattenObjectIds: true });
  return {
    id: _id,
    categoriaId,
    nome,
    descricao,
    preco,
    esgotado,
    ordem,
    gruposOpcoesIds,
    fotoChave,
  };
}

/** Toda consulta filtra por tenantId: produto de outra loja é como se não existisse. */
export class RepositorioProdutosMongodb
  extends RepositorioOrdenadoDaLoja<DocumentoProduto, Produto>
  implements RepositorioProdutos
{
  protected readonly paraEntidade = paraProduto;

  listarDaCategoria(
    tenantId: TenantId,
    categoriaId: string,
  ): Promise<Produto[]> {
    return this.listarOnde(tenantId, { categoriaId });
  }

  async inserir(tenantId: TenantId, produto: ProdutoNovo): Promise<Produto> {
    const [criado] = await this.modelo.create([
      { ...produto, gruposOpcoesIds: [...produto.gruposOpcoesIds], tenantId },
    ]);
    return paraProduto(criado);
  }

  async substituirFoto(
    tenantId: TenantId,
    produtoId: string,
    fotoChave: string | null,
  ): Promise<Produto | null> {
    return converterSeExiste(
      await this.modelo.findOneAndUpdate(
        { _id: produtoId, tenantId },
        { $set: { fotoChave } },
        { returnDocument: 'before' },
      ),
      paraProduto,
    );
  }

  async desvincularGrupo(tenantId: TenantId, grupoId: string): Promise<void> {
    await this.modelo.updateMany(
      { tenantId, gruposOpcoesIds: grupoId },
      { $pull: { gruposOpcoesIds: grupoId } },
    );
  }
}
