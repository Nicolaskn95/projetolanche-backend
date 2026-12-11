import { Schema, Types } from 'mongoose';

import { PROVEDORES_PIX, type ProvedorPix } from '../../../../contratos';

/** Coleção `estados_conexao_pix` (ARQUITETURA-BANCO.md, seção 4.15). */
export const MODELO_ESTADOS_CONEXAO_PIX = 'EstadoConexaoPix';
export const COLECAO_ESTADOS_CONEXAO_PIX = 'estados_conexao_pix';

export interface DocumentoEstadoConexaoPix {
  tenantId: Types.ObjectId;
  /** SHA-256 do estado; o estado em si nunca é gravado (RNF08). */
  estadoHash: string;
  /** Ausente no estado de antes de haver mais de um provedor (é o Mercado Pago). */
  provedor?: ProvedorPix;
  expiraEm: Date;
}

export const estadosConexaoPixEsquema = new Schema<DocumentoEstadoConexaoPix>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    estadoHash: { type: String, required: true },
    provedor: { type: String, enum: PROVEDORES_PIX },
    expiraEm: { type: Date, required: true },
  },
  { collection: COLECAO_ESTADOS_CONEXAO_PIX, versionKey: false },
);

estadosConexaoPixEsquema.index(
  { tenantId: 1, estadoHash: 1 },
  { unique: true },
);
estadosConexaoPixEsquema.index({ expiraEm: 1 }, { expireAfterSeconds: 0 });
