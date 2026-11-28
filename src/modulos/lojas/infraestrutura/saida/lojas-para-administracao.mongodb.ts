import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import { filtroDepoisDe } from '../../../../compartilhado/paginacao/filtro-depois-de';
import { tenantIdDe } from '../../../../compartilhado/tenant/tenant-id';
import type {
  LojaParaAdministracao,
  LojasParaAdministracao,
} from '../../aplicacao/portas/lojas-para-administracao.porta';
import type { DocumentoLoja } from './lojas.esquema';

/** Pelo índice `{ criadoEm: -1, _id: -1 }` (seção 4.2); sem `tenantId`, de propósito (Super Admin). */
export class LojasParaAdministracaoMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements LojasParaAdministracao
{
  async listarPagina(
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<readonly LojaParaAdministracao[]> {
    const lojas = await this.modelo
      .find(filtroDepoisDe('criadoEm', depoisDe))
      .sort({ criadoEm: -1, _id: -1 })
      .limit(limite)
      .select({
        nome: 1,
        slug: 1,
        criadoEm: 1,
        situacao: 1,
        bloqueadaPeloSuperAdmin: 1,
      })
      .lean();
    return lojas.map((loja) => ({
      tenantId: tenantIdDe(loja._id.toString()),
      nome: loja.nome,
      slug: loja.slug,
      criadoEm: loja.criadoEm,
      situacao: loja.situacao,
      bloqueadaPeloSuperAdmin: loja.bloqueadaPeloSuperAdmin === true,
    }));
  }
}
