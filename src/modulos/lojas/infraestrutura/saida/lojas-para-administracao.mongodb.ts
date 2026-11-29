import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { campoLigado } from '../../../../compartilhado/banco/campo-ligado';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import { filtroDepoisDe } from '../../../../compartilhado/paginacao/filtro-depois-de';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type {
  LojaParaAdministracao,
  LojasParaAdministracao,
} from '../../aplicacao/portas/lojas-para-administracao.porta';
import type { SituacaoLoja } from '../../dominio/loja';
import type { DocumentoLoja } from './lojas.esquema';

const CAMPOS_ADMINISTRACAO = {
  nome: 1,
  slug: 1,
  criadoEm: 1,
  situacao: 1,
  bloqueadaPeloSuperAdmin: 1,
} as const;

function paraLojaAdministracao(
  loja: Pick<
    DocumentoLoja,
    'nome' | 'slug' | 'criadoEm' | 'situacao' | 'bloqueadaPeloSuperAdmin'
  > & { _id: { toString(): string } },
): LojaParaAdministracao {
  return {
    tenantId: tenantIdDe(loja._id.toString()),
    nome: loja.nome,
    slug: loja.slug,
    criadoEm: loja.criadoEm,
    situacao: loja.situacao,
    bloqueadaPeloSuperAdmin: campoLigado(loja.bloqueadaPeloSuperAdmin),
  };
}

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
      .select(CAMPOS_ADMINISTRACAO)
      .lean();
    return lojas.map(paraLojaAdministracao);
  }

  /** Sem `tenantId` no filtro além do próprio identificador: consulta do Super Admin (seção 4.2). */
  async obter(tenantId: TenantId): Promise<LojaParaAdministracao | null> {
    const loja = await this.modelo
      .findById(tenantId)
      .select(CAMPOS_ADMINISTRACAO)
      .lean();
    return converterSeExiste(loja, paraLojaAdministracao);
  }

  /** `$group` pelo índice `{ situacao: 1 }`; sem `tenantId`, de propósito (Super Admin, seção 4.2). */
  async contarPorSituacao(): Promise<Record<SituacaoLoja, number>> {
    const grupos = await this.modelo.aggregate<{
      _id: SituacaoLoja;
      quantidade: number;
    }>([{ $group: { _id: '$situacao', quantidade: { $sum: 1 } } }]);
    const contagem: Record<SituacaoLoja, number> = {
      teste: 0,
      ativa: 0,
      inadimplente: 0,
      bloqueada: 0,
    };
    for (const { _id, quantidade } of grupos) {
      contagem[_id] = quantidade;
    }
    return contagem;
  }

  async listarIdsPorSituacao(
    situacao: SituacaoLoja,
  ): Promise<readonly TenantId[]> {
    const lojas = await this.modelo
      .find({ situacao })
      .select({ _id: 1 })
      .lean();
    return lojas.map(({ _id }) => tenantIdDe(_id.toString()));
  }
}
