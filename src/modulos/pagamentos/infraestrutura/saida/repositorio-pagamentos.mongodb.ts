import type { HydratedDocument } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { entidadeDaLoja } from '../../../../compartilhado/banco/entidade-da-loja';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioPagamentos } from '../../aplicacao/portas/repositorio-pagamentos.porta';
import {
  SITUACAO_INICIAL_PAGAMENTO,
  type PagamentoPix,
  type PagamentoPixNovo,
} from '../../dominio/pagamento-pix';
import type { DocumentoPagamento } from './pagamentos.esquema';

/** O documento já tem só os campos do pagamento (seção 4.11). */
const paraPagamento = (
  documento: HydratedDocument<DocumentoPagamento>,
): PagamentoPix =>
  entidadeDaLoja(documento.toObject({ flattenObjectIds: true }));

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
  async buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null> {
    return converterSeExiste(
      await this.modelo.findOne({ tenantId, pedidoId }),
      paraPagamento,
    );
  }
}
