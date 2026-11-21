import { Schema, type Types } from 'mongoose';

/** Coleção `contadores` (ARQUITETURA-BANCO.md, seção 4.15). */
export const MODELO_CONTADORES = 'Contador';
export const COLECAO_CONTADORES = 'contadores';

/** Único nome da etapa 2: o número do pedido. */
export const CONTADOR_PEDIDO = 'pedido';

export interface DocumentoContador {
  tenantId: Types.ObjectId;
  nome: typeof CONTADOR_PEDIDO;
  valor: number;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const contadoresEsquema = new Schema<DocumentoContador>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    nome: { type: String, enum: [CONTADOR_PEDIDO], required: true },
    valor: { type: Number, required: true },
  },
  {
    collection: COLECAO_CONTADORES,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

contadoresEsquema.index({ tenantId: 1, nome: 1 }, { unique: true });
