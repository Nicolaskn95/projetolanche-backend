import { Schema, type Types } from 'mongoose';

/** Coleção `produtos` (ARQUITETURA-BANCO.md, seção 4.5). */
export const MODELO_PRODUTOS = 'Produto';
export const COLECAO_PRODUTOS = 'produtos';

export interface DocumentoProduto {
  tenantId: Types.ObjectId;
  categoriaId: Types.ObjectId;
  nome: string;
  descricao: string;
  /** Chave da foto no armazenamento (seção 10); `null` se o produto não tem foto. */
  fotoChave: string | null;
  preco: number;
  esgotado: boolean;
  ordem: number;
  gruposOpcoesIds: Types.ObjectId[];
  criadoEm: Date;
  atualizadoEm: Date;
}

export const produtosEsquema = new Schema<DocumentoProduto>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    categoriaId: { type: Schema.Types.ObjectId, required: true },
    nome: { type: String, required: true },
    descricao: { type: String, default: '' },
    fotoChave: { type: String, default: null },
    preco: { type: Number, required: true },
    esgotado: { type: Boolean, required: true, default: false },
    ordem: { type: Number, required: true },
    gruposOpcoesIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  {
    collection: COLECAO_PRODUTOS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

produtosEsquema.index({ tenantId: 1, categoriaId: 1, ordem: 1 });
produtosEsquema.index({ tenantId: 1, gruposOpcoesIds: 1 });
