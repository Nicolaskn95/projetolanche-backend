import { Schema, type Types } from 'mongoose';

/** Coleção `zonas_entrega` (ARQUITETURA-BANCO.md, seção 4.8). */
export const MODELO_ZONAS_ENTREGA = 'ZonaEntrega';
export const COLECAO_ZONAS_ENTREGA = 'zonas_entrega';

export interface DocumentoZonaEntrega {
  tenantId: Types.ObjectId;
  cidade: string;
  bairro: string;
  cidadeNormalizada: string;
  bairroNormalizado: string;
  taxa: number;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const zonasEntregaEsquema = new Schema<DocumentoZonaEntrega>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    cidade: { type: String, required: true },
    bairro: { type: String, required: true },
    cidadeNormalizada: { type: String, required: true },
    bairroNormalizado: { type: String, required: true },
    taxa: { type: Number, required: true },
  },
  {
    collection: COLECAO_ZONAS_ENTREGA,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

/** Unicidade (ZONA_ENTREGA_DUPLICADA), busca da zona de um endereço e listagem ordenada. */
zonasEntregaEsquema.index(
  { tenantId: 1, cidadeNormalizada: 1, bairroNormalizado: 1 },
  { unique: true },
);
