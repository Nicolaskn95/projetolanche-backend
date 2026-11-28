import { Schema } from 'mongoose';

/** Coleção `planos` (ARQUITETURA-BANCO.md, seção 4.13). Sem `tenantId`: é da plataforma. */
export const MODELO_PLANOS = 'Plano';
export const COLECAO_PLANOS = 'planos';

export interface DocumentoPlano {
  nome: string;
  valorMensal: number;
  ativo: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const planosEsquema = new Schema<DocumentoPlano>(
  {
    nome: { type: String, required: true },
    valorMensal: { type: Number, required: true },
    ativo: { type: Boolean, required: true, default: true },
  },
  {
    collection: COLECAO_PLANOS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

planosEsquema.index({ ativo: 1, criadoEm: 1 });
