import type { AnyBulkWriteOperation, UpdateQuery } from 'mongoose';

import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PosicaoItem } from '../../dominio/ordenacao';

/** Base das coleções do cardápio com campo `ordem` (categorias e produtos). */
export abstract class RepositorioOrdenadoDaLoja<D, E> extends RepositorioDaLoja<
  D,
  E
> {
  /** Grava as alterações e devolve o item inteiro; `null` se ele não existe nessa loja. */
  atualizar(
    tenantId: TenantId,
    id: string,
    alteracoes: UpdateQuery<D>,
  ): Promise<E | null> {
    return this.gravarCampos(tenantId, id, alteracoes);
  }

  /** Grava a ordem de cada item indicado, só entre os da loja. */
  async regravarOrdem(
    tenantId: TenantId,
    posicoes: readonly PosicaoItem[],
  ): Promise<void> {
    await this.modelo.bulkWrite(
      posicoes.map(({ id, ordem }): AnyBulkWriteOperation => ({
        updateOne: {
          filter: { _id: id, tenantId },
          update: { $set: { ordem } },
        },
      })),
    );
  }
}
