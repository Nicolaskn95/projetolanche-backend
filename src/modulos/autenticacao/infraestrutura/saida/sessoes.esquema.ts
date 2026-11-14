import { Schema, Types } from 'mongoose';

/** Coleção `sessoes` (ARQUITETURA-BANCO.md, seção 4.15). */
export const MODELO_SESSOES = 'Sessao';
export const COLECAO_SESSOES = 'sessoes';

export interface DocumentoSessao {
  usuarioId: Types.ObjectId;
  /** Presente quando o usuário é lojista. */
  tenantId: Types.ObjectId | null;
  /** SHA-256 do token de renovação. */
  tokenHash: string;
  ultimoUsoEm: Date;
  expiraEm: Date;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const sessoesEsquema = new Schema<DocumentoSessao>(
  {
    usuarioId: { type: Schema.Types.ObjectId, required: true },
    tenantId: { type: Schema.Types.ObjectId, default: null },
    tokenHash: { type: String, required: true },
    ultimoUsoEm: { type: Date, required: true },
    expiraEm: { type: Date, required: true },
  },
  {
    collection: COLECAO_SESSOES,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

sessoesEsquema.index({ tokenHash: 1 }, { unique: true });
sessoesEsquema.index({ usuarioId: 1 });
// O MongoDB apaga a sessão quando expiraEm passa.
sessoesEsquema.index({ expiraEm: 1 }, { expireAfterSeconds: 0 });
