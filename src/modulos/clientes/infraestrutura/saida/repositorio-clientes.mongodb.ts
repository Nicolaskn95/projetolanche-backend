import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { converterExistentes } from '../../../../compartilhado/banco/converter-existentes';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import type { EnderecoEntrega } from '../../../../contratos';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import { filtroDepoisDe } from '../../../../compartilhado/paginacao/filtro-depois-de';
import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  PedidoDoCliente,
  RepositorioClientes,
} from '../../aplicacao/portas/repositorio-clientes.porta';
import type { Cliente } from '../../dominio/cliente';
import { paraCliente } from './para-cliente';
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

  async buscar(tenantId: TenantId, clienteId: string): Promise<Cliente | null> {
    const documento = await this.modelo.findOne({
      _id: clienteId,
      tenantId,
      anonimizadoEm: null,
    });
    return converterSeExiste(documento, paraCliente);
  }

  /** Só o cliente ainda não anonimizado: o filtro `anonimizadoEm: null` faz a repetição devolver `false`. */
  async anonimizar(
    tenantId: TenantId,
    clienteId: string,
    instante: Date,
  ): Promise<boolean> {
    return atualizouUmDocumento(
      await this.modelo.updateOne(
        { _id: clienteId, tenantId, anonimizadoEm: null },
        {
          $set: {
            nome: null,
            whatsapp: null,
            enderecos: [],
            anonimizadoEm: instante,
          },
        },
      ),
    );
  }

  /** Pelo índice `{ tenantId, ultimoPedidoEm, _id }` (seção 4.7), os dois decrescentes. */
  async listarPagina(
    tenantId: TenantId,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Cliente[]> {
    const documentos = await this.modelo
      .find({
        tenantId,
        anonimizadoEm: null,
        ...filtroDepoisDe('ultimoPedidoEm', depoisDe),
      })
      .sort({ ultimoPedidoEm: -1, _id: -1 })
      .limit(limite);
    return converterExistentes(documentos, paraCliente);
  }
}
