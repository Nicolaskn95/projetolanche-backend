import { Schema, type Types } from 'mongoose';

import type { Coordenadas, EnderecoEntrega } from '../../../../contratos';

/** Coleção `clientes` (ARQUITETURA-BANCO.md, seção 4.7). */
export const MODELO_CLIENTES = 'Cliente';
export const COLECAO_CLIENTES = 'clientes';

export interface DocumentoCliente {
  tenantId: Types.ObjectId;
  nome: string | null;
  whatsapp: string | null;
  enderecos: (EnderecoEntrega & {
    _id: Types.ObjectId;
    pontoEntrega: Coordenadas | null;
  })[];
  totalPedidos: number;
  ultimoPedidoEm: Date | null;
  anonimizadoEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

const textoOpcional = { type: String, default: null };
const textoObrigatorio = { type: String, required: true };

/** Ponto de entrega confirmado no pedido do modo raio (p13); dado pessoal, sai na exclusão (RNF09). */
const pontoEsquema = new Schema<Coordenadas>(
  {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  { _id: false },
);

/** Subdocumento com `_id` próprio, para poder ser referenciado (seção 4.1). */
const enderecoEsquema = new Schema<
  EnderecoEntrega & { pontoEntrega: Coordenadas | null }
>({
  cep: textoObrigatorio,
  logradouro: textoObrigatorio,
  numero: textoObrigatorio,
  complemento: textoOpcional,
  pontoReferencia: textoOpcional,
  bairro: textoObrigatorio,
  cidade: textoObrigatorio,
  uf: textoOpcional,
  pontoEntrega: { type: pontoEsquema, default: null },
});

export const clientesEsquema = new Schema<DocumentoCliente>(
  {
    tenantId: { type: Schema.Types.ObjectId, required: true },
    nome: textoOpcional,
    whatsapp: textoOpcional,
    enderecos: { type: [enderecoEsquema], default: [] },
    totalPedidos: { type: Number, required: true, default: 0 },
    ultimoPedidoEm: { type: Date, default: null },
    // Etapa 7 (RNF09).
    anonimizadoEm: { type: Date, default: null },
  },
  {
    collection: COLECAO_CLIENTES,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

/** Um cliente por WhatsApp em cada loja; os anonimizados (whatsapp `null`) não colidem. */
clientesEsquema.index(
  { tenantId: 1, whatsapp: 1 },
  { unique: true, partialFilterExpression: { whatsapp: { $type: 'string' } } },
);
/** Lista de clientes do RF13. */
clientesEsquema.index({ tenantId: 1, ultimoPedidoEm: -1, _id: -1 });
