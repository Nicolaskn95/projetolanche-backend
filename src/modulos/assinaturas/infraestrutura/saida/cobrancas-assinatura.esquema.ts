import { Schema, type Types } from 'mongoose';

/** Coleção `cobrancas_assinatura` (ARQUITETURA-BANCO.md, seção 4.15): uma linha por mensalidade aprovada. */
export const MODELO_COBRANCAS_ASSINATURA = 'CobrancaAssinatura';
export const COLECAO_COBRANCAS_ASSINATURA = 'cobrancas_assinatura';

export interface DocumentoCobrancaAssinatura {
  tenantId: Types.ObjectId;
  idCobranca: string;
  idAssinatura: string;
  /** Centavos aprovados. */
  valor: number;
  cobradaEm: Date;
}

export const cobrancasAssinaturaEsquema =
  new Schema<DocumentoCobrancaAssinatura>(
    {
      tenantId: { type: Schema.Types.ObjectId, required: true },
      idCobranca: { type: String, required: true },
      idAssinatura: { type: String, required: true },
      valor: { type: Number, required: true },
      cobradaEm: { type: Date, required: true },
    },
    { collection: COLECAO_COBRANCAS_ASSINATURA, versionKey: false },
  );

// RNF10: a mesma cobrança notificada N vezes conta uma vez.
cobrancasAssinaturaEsquema.index({ idCobranca: 1 }, { unique: true });
cobrancasAssinaturaEsquema.index({ tenantId: 1, cobradaEm: -1 });
