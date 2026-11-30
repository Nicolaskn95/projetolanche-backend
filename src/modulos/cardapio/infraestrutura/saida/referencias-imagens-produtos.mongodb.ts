import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type {
  ReferenciaImagem,
  ReferenciasImagens,
} from '../../../../compartilhado/imagens/referencias-imagens.porta';
import { tenantIdDe } from '../../../../compartilhado/tenant/tenant-id';
import type { DocumentoProduto } from './produtos.esquema';

/** Os `fotoChave` de todos os produtos; sem `tenantId` no filtro, de propósito (limpeza de imagens, RNF17). */
export class ReferenciasImagensProdutosMongodb
  extends RepositorioMongoose<DocumentoProduto>
  implements ReferenciasImagens
{
  async listarDeTodasAsLojas(): Promise<readonly ReferenciaImagem[]> {
    const produtos = await this.modelo
      .find({ fotoChave: { $ne: null } })
      .select({ tenantId: 1, fotoChave: 1 })
      .lean();
    return produtos.flatMap(({ tenantId, fotoChave }) =>
      fotoChave === null
        ? []
        : [{ tenantId: tenantIdDe(tenantId.toString()), chave: fotoChave }],
    );
  }
}
