import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type {
  ReferenciaImagem,
  ReferenciasImagens,
} from '../../../../compartilhado/imagens/referencias-imagens.porta';
import { tenantIdDe } from '../../../../compartilhado/tenant/tenant-id';
import type { DocumentoLoja } from './lojas.esquema';

/** Os `logoChave` de todas as lojas; sem `tenantId` no filtro, de propósito (limpeza de imagens, RNF17). */
export class ReferenciasImagensLojasMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements ReferenciasImagens
{
  async listarDeTodasAsLojas(): Promise<readonly ReferenciaImagem[]> {
    const lojas = await this.modelo
      .find({ logoChave: { $ne: null } })
      .select({ logoChave: 1 })
      .lean();
    return lojas.flatMap(({ _id, logoChave }) =>
      logoChave === null
        ? []
        : [{ tenantId: tenantIdDe(_id.toString()), chave: logoChave }],
    );
  }
}
