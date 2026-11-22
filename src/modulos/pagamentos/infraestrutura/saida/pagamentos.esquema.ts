import { Schema, type Types } from 'mongoose';

import {
  PROVEDORES_PIX,
  SITUACOES_PAGAMENTO_PIX,
  type ProvedorPix,
  type SituacaoPagamentoPix,
} from '../../../../contratos';

/** Coleção `pagamentos` (ARQUITETURA-BANCO.md, seção 4.11): um documento por pedido PIX. */
export const MODELO_PAGAMENTOS = 'Pagamento';
export const COLECAO_PAGAMENTOS = 'pagamentos';

export interface DocumentoPagamento {
  tenantId: Types.ObjectId;
  pedidoId: Types.ObjectId;
  provedor: ProvedorPix;
  idExterno: string;
  idConta: string;
  /** Centavos; igual ao total do pedido. */
  valor: number;
  situacao: SituacaoPagamentoPix;
  expiraEm: Date;
  copiaECola: string;
  aprovadoEm?: Date;
  estornoSolicitadoEm?: Date;
  estornadoEm?: Date;
  estornoFalhouEm?: Date;
}

const textoObrigatorio = { type: String, required: true };

export const pagamentosEsquema = new Schema<DocumentoPagamento>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    pedidoId: { type: Schema.Types.ObjectId, required: true },
    provedor: { type: String, enum: PROVEDORES_PIX, required: true },
    idExterno: textoObrigatorio,
    idConta: textoObrigatorio,
    valor: { type: Number, required: true },
    situacao: { type: String, enum: SITUACOES_PAGAMENTO_PIX, required: true },
    expiraEm: { type: Date, required: true },
    copiaECola: textoObrigatorio,
    aprovadoEm: Date,
    estornoSolicitadoEm: Date,
    estornadoEm: Date,
    estornoFalhouEm: Date,
  },
  { collection: COLECAO_PAGAMENTOS, versionKey: false },
);

pagamentosEsquema.index({ tenantId: 1, pedidoId: 1 }, { unique: true });
pagamentosEsquema.index({ provedor: 1, idExterno: 1 }, { unique: true });
pagamentosEsquema.index({ situacao: 1, expiraEm: 1 });
pagamentosEsquema.index({
  tenantId: 1,
  situacao: 1,
  estornoSolicitadoEm: -1,
});
