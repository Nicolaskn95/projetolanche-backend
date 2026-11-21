import type { EnderecoEntrega } from '../../../../contratos';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  PedidoDoCliente,
  RepositorioClientes,
} from '../../aplicacao/portas/repositorio-clientes.porta';
import type { DocumentoCliente } from './clientes.esquema';

function semId({
  cep,
  logradouro,
  numero,
  complemento,
  pontoReferencia,
  bairro,
  cidade,
  uf,
}: EnderecoEntrega): EnderecoEntrega {
  return {
    cep,
    logradouro,
    numero,
    complemento,
    pontoReferencia,
    bairro,
    cidade,
    uf,
  };
}

/** Toda consulta filtra por tenantId: o mesmo WhatsApp em outra loja é outro cliente (RNF14). */
export class RepositorioClientesMongodb
  extends RepositorioMongoose<DocumentoCliente>
  implements RepositorioClientes
{
  async enderecosDe(
    tenantId: TenantId,
    whatsapp: string,
  ): Promise<EnderecoEntrega[]> {
    // O índice único deixa no máximo um; sem cliente, a lista sai vazia.
    const clientes = await this.modelo.find({ tenantId, whatsapp });
    return clientes.flatMap(({ enderecos }) => enderecos.map(semId));
  }

  async registrarPedido(
    tenantId: TenantId,
    whatsapp: string,
    { nome, ultimoPedidoEm, enderecosNovos }: PedidoDoCliente,
  ): Promise<string> {
    const cliente = await this.modelo.findOneAndUpdate(
      { tenantId, whatsapp },
      {
        $set: { nome, ultimoPedidoEm },
        $inc: { totalPedidos: 1 },
        $push: { enderecos: { $each: [...enderecosNovos] } },
      },
      { upsert: true, returnDocument: 'after' },
    );
    return cliente._id.toHexString();
  }
}
