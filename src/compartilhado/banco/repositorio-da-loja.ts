import type { HydratedDocument, QueryFilter, UpdateQuery } from 'mongoose';

import type { TenantId } from '../tenant/tenant-id';
import { converterSeExiste } from './converter-se-existe';
import { RepositorioMongoose } from './repositorio-mongoose';

const DEPOIS = { returnDocument: 'after' } as const;

/**
 * Base das coleções de uma loja (todo documento com `tenantId`): cada operação filtra pelo
 * `tenantId`, então item de outra loja é como se não existisse (RNF01, RNF08).
 */
export abstract class RepositorioDaLoja<D, E> extends RepositorioMongoose<D> {
  /** Converte o documento lido no item do domínio. */
  protected abstract readonly paraEntidade: (
    documento: HydratedDocument<D>,
  ) => E;

  /** Todos os itens da loja, sem ordem garantida. */
  listar(tenantId: TenantId): Promise<E[]> {
    return this.listarOnde(tenantId, {});
  }

  /** Os itens da loja entre os identificadores, sem ordem garantida; os de outra loja não vêm. */
  listarPorIds(tenantId: TenantId, ids: readonly string[]): Promise<E[]> {
    return this.listarOnde(tenantId, { _id: { $in: [...ids] } });
  }

  /** `null` se o item não existe nessa loja. */
  async buscar(tenantId: TenantId, id: string): Promise<E | null> {
    return converterSeExiste(
      await this.modelo.findOne({ _id: id, tenantId }),
      this.paraEntidade,
    );
  }

  /** Devolve o item excluído; `null` se ele não existe nessa loja. */
  async excluir(tenantId: TenantId, id: string): Promise<E | null> {
    return converterSeExiste(
      await this.modelo.findOneAndDelete({ _id: id, tenantId }),
      this.paraEntidade,
    );
  }

  /** Itens da loja que atendem ao filtro; o `tenantId` sempre prevalece sobre o filtro. */
  protected async listarOnde(
    tenantId: TenantId,
    filtro: QueryFilter<D>,
  ): Promise<E[]> {
    return (await this.modelo.find({ ...filtro, tenantId })).map(
      this.paraEntidade,
    );
  }

  /** Grava os campos e devolve o item alterado; `null` se ele não existe nessa loja. */
  protected async gravarCampos(
    tenantId: TenantId,
    id: string,
    campos: UpdateQuery<D>,
  ): Promise<E | null> {
    return converterSeExiste(
      await this.modelo.findOneAndUpdate(
        { _id: id, tenantId },
        { $set: campos },
        DEPOIS,
      ),
      this.paraEntidade,
    );
  }
}
