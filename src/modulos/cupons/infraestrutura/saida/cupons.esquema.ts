import { Schema, type Types } from 'mongoose';

/** Coleção `cupons` (ARQUITETURA-BANCO.md, seção 4.12). */
export const MODELO_CUPONS = 'Cupom';
export const COLECAO_CUPONS = 'cupons';

export interface DocumentoCupom {
  tenantId: Types.ObjectId;
  codigo: string;
  tipo: 'valor_fixo' | 'percentual';
  valor: number;
  /** Data civil `AAAA-MM-DD` (exceção à regra de datas, seção 4.12). */
  validoAte: string | null;
  subtotalMinimo: number;
  limiteUsos: number | null;
  umUsoPorCliente: boolean;
  usosRealizados: number;
  ativo: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const cuponsEsquema = new Schema<DocumentoCupom>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    codigo: { type: String, required: true },
    tipo: { type: String, required: true, enum: ['valor_fixo', 'percentual'] },
    valor: { type: Number, required: true },
    validoAte: { type: String, default: null },
    subtotalMinimo: { type: Number, required: true },
    limiteUsos: { type: Number, default: null },
    umUsoPorCliente: { type: Boolean, required: true },
    usosRealizados: { type: Number, required: true, default: 0 },
    ativo: { type: Boolean, required: true, default: true },
  },
  {
    collection: COLECAO_CUPONS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

/** Código único por loja; a última chave, `codigo`, identifica o índice (CUPOM_CODIGO_DUPLICADO). */
cuponsEsquema.index({ tenantId: 1, codigo: 1 }, { unique: true });
