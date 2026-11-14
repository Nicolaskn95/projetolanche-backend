import { Schema, Types } from 'mongoose';

/** Coleção `tokens_redefinicao_senha` (ARQUITETURA-BANCO.md, seção 4.15). */
export const MODELO_TOKENS_REDEFINICAO = 'TokenRedefinicaoSenha';
export const COLECAO_TOKENS_REDEFINICAO = 'tokens_redefinicao_senha';

export interface DocumentoTokenRedefinicao {
  usuarioId: Types.ObjectId;
  /** Presente quando o usuário é lojista. */
  tenantId: Types.ObjectId | null;
  /** SHA-256 do token enviado por e-mail. */
  tokenHash: string;
  expiraEm: Date;
  usadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const tokensRedefinicaoEsquema = new Schema<DocumentoTokenRedefinicao>(
  {
    usuarioId: { type: Schema.Types.ObjectId, required: true },
    tenantId: { type: Schema.Types.ObjectId, default: null },
    tokenHash: { type: String, required: true },
    expiraEm: { type: Date, required: true },
    usadoEm: { type: Date, default: null },
  },
  {
    collection: COLECAO_TOKENS_REDEFINICAO,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

tokensRedefinicaoEsquema.index({ tokenHash: 1 }, { unique: true });
tokensRedefinicaoEsquema.index({ usuarioId: 1 });
// O MongoDB apaga o token quando expiraEm passa.
tokensRedefinicaoEsquema.index({ expiraEm: 1 }, { expireAfterSeconds: 0 });
