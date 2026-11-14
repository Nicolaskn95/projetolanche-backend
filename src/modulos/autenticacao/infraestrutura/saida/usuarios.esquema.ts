import { Schema, Types } from 'mongoose';

import type { PapelUsuario } from '../../../../contratos';

/** Coleção `usuarios` (ARQUITETURA-BANCO.md, seção 4.3). */
export const MODELO_USUARIOS = 'Usuario';
export const COLECAO_USUARIOS = 'usuarios';

export interface DocumentoUsuario {
  /** Presente só para lojista. */
  tenantId?: Types.ObjectId;
  nome: string;
  /** Sempre em minúsculas. */
  email: string;
  senhaHash: string;
  papel: PapelUsuario;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const usuariosEsquema = new Schema<DocumentoUsuario>(
  {
    tenantId: { type: Schema.Types.ObjectId },
    nome: { type: String, required: true },
    email: { type: String, required: true },
    senhaHash: { type: String, required: true },
    papel: { type: String, enum: ['lojista', 'super_admin'], required: true },
  },
  {
    collection: COLECAO_USUARIOS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

usuariosEsquema.index({ email: 1 }, { unique: true });
usuariosEsquema.index({ tenantId: 1 });
