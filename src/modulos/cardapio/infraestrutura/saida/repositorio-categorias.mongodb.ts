import type { HydratedDocument } from 'mongoose';

import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioCategorias } from '../../aplicacao/portas/repositorio-categorias.porta';
import type { Categoria, CategoriaNova } from '../../dominio/categoria';
import type { DocumentoCategoria } from './categorias.esquema';
import { RepositorioOrdenadoDaLoja } from './repositorio-ordenado.mongodb';

function paraCategoria(
  documento: HydratedDocument<DocumentoCategoria>,
): Categoria {
  const { _id, nome, ordem, ativa } = documento.toObject({
    flattenObjectIds: true,
  });
  return { id: _id, nome, ordem, ativa };
}

/** Toda consulta filtra por tenantId: categoria de outra loja é como se não existisse. */
export class RepositorioCategoriasMongodb
  extends RepositorioOrdenadoDaLoja<DocumentoCategoria, Categoria>
  implements RepositorioCategorias
{
  protected readonly paraEntidade = paraCategoria;

  async inserir(
    tenantId: TenantId,
    categoria: CategoriaNova,
  ): Promise<Categoria> {
    const [criada] = await this.modelo.create([{ ...categoria, tenantId }]);
    return paraCategoria(criada);
  }
}
