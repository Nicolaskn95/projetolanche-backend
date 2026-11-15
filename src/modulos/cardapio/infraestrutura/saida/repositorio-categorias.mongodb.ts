import type { HydratedDocument } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioCategorias } from '../../aplicacao/portas/repositorio-categorias.porta';
import type {
  AlteracoesCategoria,
  Categoria,
  CategoriaNova,
} from '../../dominio/categoria';
import type { PosicaoItem } from '../../dominio/ordenacao';
import type { DocumentoCategoria } from './categorias.esquema';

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
  extends RepositorioDaLoja<DocumentoCategoria, Categoria>
  implements RepositorioCategorias
{
  protected readonly paraEntidade = paraCategoria;

  async listar(tenantId: TenantId): Promise<Categoria[]> {
    return (await this.modelo.find({ tenantId })).map(paraCategoria);
  }

  async inserir(
    tenantId: TenantId,
    categoria: CategoriaNova,
  ): Promise<Categoria> {
    const [criada] = await this.modelo.create([{ ...categoria, tenantId }]);
    return paraCategoria(criada);
  }

  async atualizar(
    tenantId: TenantId,
    categoriaId: string,
    alteracoes: AlteracoesCategoria,
  ): Promise<Categoria | null> {
    return converterSeExiste(
      await this.modelo.findOneAndUpdate(
        { _id: categoriaId, tenantId },
        { $set: alteracoes },
        { returnDocument: 'after' },
      ),
      paraCategoria,
    );
  }

  async regravarOrdem(
    tenantId: TenantId,
    posicoes: readonly PosicaoItem[],
  ): Promise<void> {
    await this.modelo.bulkWrite(
      posicoes.map(({ id, ordem }) => ({
        updateOne: {
          filter: { _id: id, tenantId },
          update: { $set: { ordem } },
        },
      })),
    );
  }
}
