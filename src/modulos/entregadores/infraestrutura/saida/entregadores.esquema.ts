import { Schema, type Types } from 'mongoose';

/** Coleção `entregadores` (ARQUITETURA-BANCO.md, seção 4.9). */
export const MODELO_ENTREGADORES = 'Entregador';
export const COLECAO_ENTREGADORES = 'entregadores';

export interface DocumentoEntregador {
  tenantId: Types.ObjectId;
  nome: string;
  whatsapp: string;
  ativo: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const entregadoresEsquema = new Schema<DocumentoEntregador>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    nome: { type: String, required: true },
    whatsapp: { type: String, required: true },
    ativo: { type: Boolean, required: true, default: true },
  },
  {
    collection: COLECAO_ENTREGADORES,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

/** Lista da loja na ordem de cadastro. */
entregadoresEsquema.index({ tenantId: 1, criadoEm: 1 });
