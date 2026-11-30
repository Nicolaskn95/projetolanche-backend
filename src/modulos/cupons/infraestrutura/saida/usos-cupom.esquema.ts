import { Schema, type Types } from 'mongoose';

/** Coleção `usos_cupom` (ARQUITETURA-BANCO.md, seção 4.15). */
export const MODELO_USOS_CUPOM = 'UsoCupom';
export const COLECAO_USOS_CUPOM = 'usos_cupom';

export interface DocumentoUsoCupom {
  tenantId: Types.ObjectId;
  cupomId: Types.ObjectId;
  pedidoId: Types.ObjectId;
  /** Ausente depois da exclusão dos dados do cliente (RNF09, etapa 7). */
  clienteWhatsapp?: string;
  umUsoPorCliente: boolean;
}

const id = { type: Schema.Types.ObjectId, required: true };

export const usosCupomEsquema = new Schema<DocumentoUsoCupom>(
  {
    tenantId: id,
    cupomId: id,
    pedidoId: id,
    clienteWhatsapp: { type: String },
    umUsoPorCliente: { type: Boolean, required: true },
  },
  { collection: COLECAO_USOS_CUPOM, versionKey: false },
);

/** Devolução por pedido: um uso por pedido. */
usosCupomEsquema.index({ tenantId: 1, pedidoId: 1 }, { unique: true });
/**
 * Um uso por cliente (seção 5.5), só nos usos de cupom com a opção: barra dois pedidos simultâneos
 * do mesmo cliente; os usos anonimizados (sem `clienteWhatsapp`, RNF09) ficam fora dele. A última chave, `clienteWhatsapp`, identifica o índice (traduzirChaveDuplicada).
 */
usosCupomEsquema.index(
  { tenantId: 1, cupomId: 1, clienteWhatsapp: 1 },
  {
    unique: true,
    partialFilterExpression: {
      umUsoPorCliente: true,
      clienteWhatsapp: { $type: 'string' },
    },
  },
);
