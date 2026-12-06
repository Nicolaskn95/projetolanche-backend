import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';

/** Como o documento sai do banco: identificadores em texto, tenantId ainda sem tipo próprio. */
type LidoDoBanco<E> = Omit<E, 'tenantId' | 'id'> & {
  _id?: string;
  tenantId: string | null;
};

/**
 * Base das coleções achadas pelo hash de um token opaco (`sessoes` e `tokens_redefinicao_senha`):
 * lê só os `campos` da entidade, com o tenantId convertido em TenantId (null para Super Admin).
 * Com `comId`, a entidade também traz o `_id` como `id` (texto).
 */
export abstract class RepositorioPorTokenHash<
  D,
  E extends { readonly tenantId: TenantId | null },
> extends RepositorioMongoose<D> {
  protected abstract readonly campos: readonly (keyof E & string)[];
  protected readonly comId: boolean = false;

  async buscarPorTokenHash(tokenHash: string): Promise<E | null> {
    return this.buscarUm({ tokenHash });
  }

  protected async buscarUm(filtro: object): Promise<E | null> {
    const projecao = Object.fromEntries([
      ['_id', this.comId ? 1 : 0],
      ...this.campos.map((campo) => [campo, 1]),
    ]) as Record<string, 0 | 1>;
    const documento = await this.modelo.findOne(filtro, projecao);
    return converterSeExiste(documento, (lido) => {
      // Só os campos projetados, com os ObjectId já em texto.
      const objeto: object = lido.toObject({ flattenObjectIds: true });
      const { _id, tenantId, ...resto } = objeto as LidoDoBanco<E>;
      return {
        ...resto,
        ...(this.comId ? { id: _id } : {}),
        tenantId: converterSeExiste(tenantId, tenantIdDe),
      } as E;
    });
  }
}
