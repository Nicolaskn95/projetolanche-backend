import type { HydratedDocument } from 'mongoose';

import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { entidadeDaLoja } from '../../../../compartilhado/banco/entidade-da-loja';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type { ProvedorPix } from '../../../../contratos';
import type {
  PagamentoDaNotificacao,
  RepositorioPagamentos,
} from '../../aplicacao/portas/repositorio-pagamentos.porta';
import {
  datasDaSituacao,
  type MudancaDeSituacao,
} from '../../dominio/mudanca-situacao';
import {
  SITUACAO_INICIAL_PAGAMENTO,
  SITUACOES_DE_ESTORNO,
  type PagamentoPix,
  type PagamentoPixNovo,
} from '../../dominio/pagamento-pix';
import type { DocumentoPagamento } from './pagamentos.esquema';

/** As datas de cada mudança de situação ficam no banco; a entidade tem só a situação (seção 4.11). */
function paraPagamento(
  documento: HydratedDocument<DocumentoPagamento>,
): PagamentoPix {
  const {
    aprovadoEm: _aprovadoEm,
    estornoSolicitadoEm: _estornoSolicitadoEm,
    estornadoEm: _estornadoEm,
    estornoFalhouEm: _estornoFalhouEm,
    ...pagamento
  } = entidadeDaLoja(documento.toObject({ flattenObjectIds: true }));
  return pagamento;
}

const paraPagamentoDaNotificacao = (
  documento: HydratedDocument<DocumentoPagamento>,
): PagamentoDaNotificacao => ({
  ...paraPagamento(documento),
  tenantId: tenantIdDe(String(documento.tenantId)),
});

/** Toda consulta filtra por tenantId: pagamento de outra loja é como se não existisse (RNF14). */
export class RepositorioPagamentosMongodb
  extends RepositorioMongoose<DocumentoPagamento>
  implements RepositorioPagamentos
{
  async inserir(
    tenantId: TenantId,
    pagamento: PagamentoPixNovo,
  ): Promise<void> {
    await this.modelo.create([
      { ...pagamento, situacao: SITUACAO_INICIAL_PAGAMENTO, tenantId },
    ]);
  }

  /** Pelo índice único `{ tenantId, pedidoId }` (seção 4.11). */
  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null> {
    return this.buscarUm({ tenantId, pedidoId });
  }

  /** Pelo índice único `{ provedor, idExterno }`; o `tenantId` vem do próprio documento (seção 4.11). */
  async buscarPorIdExternoDaNotificacao(
    provedor: ProvedorPix,
    idExterno: string,
  ): Promise<PagamentoDaNotificacao | null> {
    const documento = await this.modelo.findOne({ provedor, idExterno });
    return converterSeExiste(documento, paraPagamentoDaNotificacao);
  }

  buscarPorId(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<PagamentoPix | null> {
    return this.buscarUm({ tenantId, _id: pagamentoId });
  }

  /** Pelo índice `{ tenantId, situacao, estornoSolicitadoEm }` (seção 4.11); sempre com o `tenantId` (RNF14). */
  async listarEstornosDesde(
    tenantId: TenantId,
    instante: Date,
  ): Promise<PagamentoPix[]> {
    const documentos = await this.modelo
      .find({
        tenantId,
        situacao: { $in: SITUACOES_DE_ESTORNO },
        estornoSolicitadoEm: { $gte: instante },
      })
      .sort({ estornoSolicitadoEm: -1, _id: -1 });
    return documentos.map(paraPagamento);
  }

  contarPendentes(tenantId: TenantId): Promise<number> {
    return this.modelo.countDocuments({ tenantId, situacao: 'pendente' });
  }

  /** Sempre com o `tenantId` no filtro (RNF14). */
  private async buscarUm(filtro: {
    readonly tenantId: TenantId;
    readonly [campo: string]: unknown;
  }): Promise<PagamentoPix | null> {
    return converterSeExiste(await this.modelo.findOne(filtro), paraPagamento);
  }

  /** Pelo índice `{ situacao, expiraEm }`; sem `tenantId` de propósito (seção 4.11 do banco). */
  async listarParaVarredura(
    vencidoAte: Date,
  ): Promise<PagamentoDaNotificacao[]> {
    const documentos = await this.modelo.find({
      $or: [
        { situacao: 'pendente', expiraEm: { $lt: vencidoAte } },
        { situacao: 'estorno_pendente' },
      ],
    });
    return documentos.map(paraPagamentoDaNotificacao);
  }

  /** Filtro `{ _id, tenantId, situacao lida }` e `$set` numa só operação (seção 4.11). */
  async mudarSituacao(
    tenantId: TenantId,
    pagamentoId: string,
    { de, para, em }: MudancaDeSituacao,
  ): Promise<boolean> {
    return atualizouUmDocumento(
      await this.modelo.updateOne(
        { _id: pagamentoId, tenantId, situacao: de },
        { $set: { situacao: para, ...datasDaSituacao(para, em) } },
      ),
    );
  }
}
