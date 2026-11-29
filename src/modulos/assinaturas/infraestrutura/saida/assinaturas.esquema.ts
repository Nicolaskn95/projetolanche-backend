import { Schema, type Types } from 'mongoose';

import {
  SITUACOES_ASSINATURA,
  type SituacaoAssinatura,
} from '../../../../contratos';

/** Coleção `assinaturas` (ARQUITETURA-BANCO.md, seção 4.14): uma por loja. */
export const MODELO_ASSINATURAS = 'Assinatura';
export const COLECAO_ASSINATURAS = 'assinaturas';

export interface DocumentoAssinatura {
  tenantId: Types.ObjectId;
  situacao: SituacaoAssinatura;
  fimTeste: Date;
  planoId: Types.ObjectId | null;
  valorMensal: number | null;
  proximaCobrancaEm: Date | null;
  idMercadoPago: string | null;
  /** Ausente nos documentos gravados antes da segunda versão: lido como `fimTeste` (seção 4.14). */
  vencimentoEm?: Date;
  /** `vencimentoEm` do último aviso por e-mail; ausente nos documentos antigos = `null` (B48). */
  avisoVencimentoEm?: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const assinaturasEsquema = new Schema<DocumentoAssinatura>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    situacao: {
      type: String,
      required: true,
      enum: SITUACOES_ASSINATURA,
      default: 'sem_assinatura',
    },
    fimTeste: { type: Date, required: true },
    planoId: { type: Schema.Types.ObjectId, default: null },
    valorMensal: { type: Number, default: null },
    proximaCobrancaEm: { type: Date, default: null },
    idMercadoPago: { type: String, default: null },
    vencimentoEm: { type: Date },
    avisoVencimentoEm: { type: Date },
  },
  {
    collection: COLECAO_ASSINATURAS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

assinaturasEsquema.index({ tenantId: 1 }, { unique: true });
// Filtro da varredura (seção 11.37; B48).
assinaturasEsquema.index({ vencimentoEm: 1 });
assinaturasEsquema.index({ fimTeste: 1 });
// Único só quando é texto: assinaturas sem Mercado Pago (`null`) não colidem (seção 4.14).
assinaturasEsquema.index(
  { idMercadoPago: 1 },
  {
    unique: true,
    partialFilterExpression: { idMercadoPago: { $type: 'string' } },
  },
);
