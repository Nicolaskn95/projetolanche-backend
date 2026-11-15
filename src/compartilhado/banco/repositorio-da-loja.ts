import type { HydratedDocument } from 'mongoose';

import type { TenantId } from '../tenant/tenant-id';
import { converterSeExiste } from './converter-se-existe';
import { RepositorioMongoose } from './repositorio-mongoose';

/**
 * Base das coleções de uma loja (todo documento com `tenantId`): cada operação filtra por
 * `{ _id, tenantId }`, então item de outra loja é como se não existisse (RNF01, RNF08).
 */
export abstract class RepositorioDaLoja<D, E> extends RepositorioMongoose<D> {
  /** Converte o documento lido no item do domínio. */
  protected abstract readonly paraEntidade: (
    documento: HydratedDocument<D>,
  ) => E;

  /** Devolve o item excluído; `null` se ele não existe nessa loja. */
  async excluir(tenantId: TenantId, id: string): Promise<E | null> {
    return converterSeExiste(
      await this.modelo.findOneAndDelete({ _id: id, tenantId }),
      this.paraEntidade,
    );
  }
}
