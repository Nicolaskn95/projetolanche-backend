import { Schema, type Types } from 'mongoose';

/** Coleção `categorias` (ARQUITETURA-BANCO.md, seção 4.4). */
export const MODELO_CATEGORIAS = 'Categoria';
export const COLECAO_CATEGORIAS = 'categorias';

export interface DocumentoCategoria {
  tenantId: Types.ObjectId;
  nome: string;
  ordem: number;
  ativa: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const categoriasEsquema = new Schema<DocumentoCategoria>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    nome: { type: String, required: true },
    ordem: { type: Number, required: true },
    ativa: { type: Boolean, required: true, default: true },
  },
  {
    collection: COLECAO_CATEGORIAS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

categoriasEsquema.index({ tenantId: 1, ordem: 1 });
