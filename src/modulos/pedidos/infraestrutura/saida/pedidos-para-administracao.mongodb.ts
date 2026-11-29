import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { PedidosParaAdministracao } from '../../aplicacao/portas/pedidos-para-administracao.porta';
import type { DocumentoPedido } from './pedidos.esquema';

/** Sem `tenantId` no filtro, de propósito: consulta do Super Admin (RF34). `countDocuments`, não a estimativa. */
export class PedidosParaAdministracaoMongodb
  extends RepositorioMongoose<DocumentoPedido>
  implements PedidosParaAdministracao
{
  contarTodosDaPlataforma(): Promise<number> {
    return this.modelo.countDocuments({});
  }
}
