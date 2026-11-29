import { campoLigado } from '../../../../compartilhado/banco/campo-ligado';
import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { filtroMaiorQue } from '../../../../compartilhado/paginacao/filtro-maior-que';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type {
  ConsultaSituacaoLoja,
  DadosSituacaoLoja,
  LojaDaVarredura,
} from '../../aplicacao/portas/situacao-loja.porta';
import type { SituacaoLoja } from '../../dominio/loja';
import type { DocumentoLoja } from './lojas.esquema';

/**
 * Adaptador da porta `ConsultaSituacaoLoja` sobre `lojas.situacao`. Fica à parte do
 * `RepositorioLojasMongodb` pelo mesmo motivo do WhatsApp: `obter` já é, ali, o da conexão PIX.
 */
export class SituacaoLojaMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements ConsultaSituacaoLoja
{
  async obter(tenantId: TenantId): Promise<DadosSituacaoLoja | null> {
    return converterSeExiste(
      await this.modelo.findById(tenantId).lean(),
      ({ situacao, bloqueadaPeloSuperAdmin, criadoEm }) => ({
        situacao,
        bloqueadaPeloSuperAdmin: campoLigado(bloqueadaPeloSuperAdmin),
        criadoEm,
      }),
    );
  }

  async gravarSituacao(
    tenantId: TenantId,
    lida: SituacaoLoja,
    nova: SituacaoLoja,
  ): Promise<boolean> {
    const resultado = await this.modelo.updateOne(
      { _id: tenantId, situacao: lida },
      { $set: { situacao: nova } },
    );
    return atualizouUmDocumento(resultado);
  }

  async gravarBloqueioManual(
    tenantId: TenantId,
    bloqueada: boolean,
  ): Promise<boolean> {
    const resultado = await this.modelo.updateOne(
      { _id: tenantId },
      { $set: { bloqueadaPeloSuperAdmin: bloqueada } },
    );
    return atualizouUmDocumento(resultado);
  }

  async listarParaVarredura(
    depoisDe: TenantId | null,
    limite: number,
  ): Promise<readonly LojaDaVarredura[]> {
    const lojas = await this.modelo
      .find(filtroMaiorQue('_id', depoisDe))
      .sort({ _id: 1 })
      .limit(limite)
      .select({ _id: 1, criadoEm: 1 })
      .lean();
    return lojas.map(({ _id, criadoEm }) => ({
      tenantId: tenantIdDe(_id.toString()),
      criadoEm,
    }));
  }
}
