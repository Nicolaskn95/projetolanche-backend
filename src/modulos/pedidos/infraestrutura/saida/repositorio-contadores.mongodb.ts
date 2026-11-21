import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioContadores } from '../../aplicacao/portas/repositorio-contadores.porta';
import { CONTADOR_PEDIDO, type DocumentoContador } from './contadores.esquema';

/**
 * `$inc` atômico, com o documento criado no primeiro pedido da loja (`upsert`). Dentro da
 * transação do pedido, dois pedidos simultâneos da mesma loja dão conflito de escrita, e a
 * unidade de trabalho repete o perdedor (ARQUITETURA.md, seção 11.10, "Numeração por loja").
 */
export class RepositorioContadoresMongodb
  extends RepositorioMongoose<DocumentoContador>
  implements RepositorioContadores
{
  async proximoNumeroPedido(tenantId: TenantId): Promise<number> {
    const contador = await this.modelo.findOneAndUpdate(
      { tenantId, nome: CONTADOR_PEDIDO },
      { $inc: { valor: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    return contador.valor;
  }
}
