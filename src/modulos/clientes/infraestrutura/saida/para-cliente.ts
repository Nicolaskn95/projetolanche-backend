import type { Cliente } from '../../dominio/cliente';
import type { DocumentoCliente } from './clientes.esquema';

/** O que a conversão lê do documento lido (o `_id` já é o ObjectId do Mongoose). */
type DocumentoLido = Pick<
  DocumentoCliente,
  'nome' | 'whatsapp' | 'totalPedidos' | 'ultimoPedidoEm'
> & { readonly _id: { toHexString(): string } };

/** `null` para o cliente anonimizado (RNF09, etapa 7), que não tem nome, WhatsApp nem último pedido. */
export function paraCliente({
  _id,
  nome,
  whatsapp,
  totalPedidos,
  ultimoPedidoEm,
}: DocumentoLido): Cliente | null {
  if (nome === null || whatsapp === null || ultimoPedidoEm === null) {
    return null;
  }
  return {
    id: _id.toHexString(),
    nome,
    whatsapp,
    totalPedidos,
    ultimoPedidoEm,
  };
}
