import { Schema, type Types } from 'mongoose';

/** Coleção `grupos_opcoes` (ARQUITETURA-BANCO.md, seção 4.6). As opções são subdocumentos com `_id`. */
export const MODELO_GRUPOS_OPCOES = 'GrupoOpcoes';
export const COLECAO_GRUPOS_OPCOES = 'grupos_opcoes';

export interface DocumentoOpcao {
  _id: Types.ObjectId;
  nome: string;
  precoAdicional: number;
  esgotada: boolean;
}

export interface DocumentoGrupoOpcoes {
  tenantId: Types.ObjectId;
  nome: string;
  minimo: number;
  maximo: number;
  opcoes: DocumentoOpcao[];
  criadoEm: Date;
  atualizadoEm: Date;
}

const opcaoEsquema = new Schema<DocumentoOpcao>({
  nome: { type: String, required: true },
  precoAdicional: { type: Number, required: true },
  esgotada: { type: Boolean, required: true, default: false },
});

export const gruposOpcoesEsquema = new Schema<DocumentoGrupoOpcoes>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    nome: { type: String, required: true },
    minimo: { type: Number, required: true },
    maximo: { type: Number, required: true },
    opcoes: { type: [opcaoEsquema], required: true },
  },
  {
    collection: COLECAO_GRUPOS_OPCOES,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

gruposOpcoesEsquema.index({ tenantId: 1, nome: 1 });
