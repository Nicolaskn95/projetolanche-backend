import { Schema, type Types } from 'mongoose';

import {
  FORMAS_PAGAMENTO,
  ORIGENS_CANCELAMENTO,
  ORIGENS_MEDICAO_DISTANCIA,
  STATUS_PEDIDO,
  TIPOS_ENTREGA,
  type Coordenadas,
  type EnderecoEntrega,
  type FormaPagamento,
  type OrigemMedicaoDistancia,
  type OrigemCancelamento,
  type StatusPedido,
  type TipoEntrega,
} from '../../../../contratos';

/** Coleção `pedidos` (ARQUITETURA-BANCO.md, seção 4.10). */
export const MODELO_PEDIDOS = 'Pedido';
export const COLECAO_PEDIDOS = 'pedidos';

export interface DocumentoOpcaoItem {
  grupoId: Types.ObjectId;
  nomeGrupo: string;
  opcaoId: Types.ObjectId;
  nome: string;
  precoAdicional: number;
}

export interface DocumentoItemPedido {
  produtoId: Types.ObjectId;
  nome: string;
  precoUnitario: number;
  quantidade: number;
  observacao: string | null;
  opcoes: DocumentoOpcaoItem[];
  total: number;
}

/** Cópia do entregador gravada no despacho (seção 4.10). */
export interface DocumentoEntregador {
  entregadorId: Types.ObjectId;
  nome: string;
  whatsapp: string;
}

/** Fotografia do cálculo da entrega (seção 4.10, p20). */
export interface DocumentoCalculoEntrega {
  modo: 'bairro' | 'raio';
  bairro: string | null;
  cidade: string | null;
  distanciaMetros: number | null;
  faixaTetoMetros: number | null;
  origemMedicao: OrigemMedicaoDistancia | null;
  pontoEntrega: Coordenadas | null;
}

export interface DocumentoPedido {
  tenantId: Types.ObjectId;
  numero: number;
  clienteId: Types.ObjectId;
  cliente: { nome: string | null; whatsapp: string | null };
  itens: DocumentoItemPedido[];
  tipo: TipoEntrega;
  endereco: EnderecoEntrega | null;
  subtotal: number;
  desconto: number;
  cupom: { cupomId: Types.ObjectId; codigo: string } | null;
  taxaEntrega: number;
  calculoEntrega: DocumentoCalculoEntrega | null;
  total: number;
  formaPagamento: FormaPagamento;
  trocoPara: number | null;
  status: StatusPedido;
  historicoStatus: { status: StatusPedido; em: Date }[];
  concluidoEm: Date | null;
  entregador: DocumentoEntregador | null;
  motivoCancelamento: string | null;
  origemCancelamento: OrigemCancelamento | null;
  canceladoEm: Date | null;
  prazoAceiteMinutos: number | null;
  limiteAceiteEm: Date | null;
  previsaoEm: Date | null;
  tokenAcompanhamento: string;
  chaveIdempotencia: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

const SEM_ID = { _id: false } as const;
const texto = { type: String, required: true };
const textoOpcional = { type: String, default: null };
const inteiro = { type: Number, required: true };
const id = { type: Schema.Types.ObjectId, required: true };
const status = { type: String, enum: STATUS_PEDIDO, required: true };

const opcaoItemEsquema = new Schema<DocumentoOpcaoItem>(
  {
    grupoId: id,
    nomeGrupo: texto,
    opcaoId: id,
    nome: texto,
    precoAdicional: inteiro,
  },
  SEM_ID,
);

const itemPedidoEsquema = new Schema<DocumentoItemPedido>(
  {
    produtoId: id,
    nome: texto,
    precoUnitario: inteiro,
    quantidade: inteiro,
    observacao: textoOpcional,
    opcoes: { type: [opcaoItemEsquema], default: [] },
    total: inteiro,
  },
  SEM_ID,
);

const entregadorEsquema = new Schema<DocumentoEntregador>(
  { entregadorId: id, nome: texto, whatsapp: texto },
  SEM_ID,
);

/** Cópia do cupom aplicado (seção 4.10, etapa 5). */
const cupomEsquema = new Schema({ cupomId: id, codigo: texto }, SEM_ID);

const enderecoEsquema = new Schema<EnderecoEntrega>(
  {
    cep: texto,
    logradouro: texto,
    numero: texto,
    complemento: textoOpcional,
    pontoReferencia: textoOpcional,
    bairro: texto,
    cidade: texto,
    uf: textoOpcional,
  },
  SEM_ID,
);

const pontoEsquema = new Schema<Coordenadas>(
  {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  SEM_ID,
);

const nuloOpcional = { type: Number, default: null };

const calculoEntregaEsquema = new Schema<DocumentoCalculoEntrega>(
  {
    modo: { type: String, enum: ['bairro', 'raio'], required: true },
    bairro: textoOpcional,
    cidade: textoOpcional,
    distanciaMetros: nuloOpcional,
    faixaTetoMetros: nuloOpcional,
    origemMedicao: {
      type: String,
      enum: [...ORIGENS_MEDICAO_DISTANCIA, null],
      default: null,
    },
    pontoEntrega: { type: pontoEsquema, default: null },
  },
  SEM_ID,
);

const historicoEsquema = new Schema(
  { status, em: { type: Date, required: true } },
  SEM_ID,
);

export const pedidosEsquema = new Schema<DocumentoPedido>(
  {
    tenantId: id,
    numero: inteiro,
    clienteId: id,
    cliente: new Schema(
      { nome: textoOpcional, whatsapp: textoOpcional },
      SEM_ID,
    ),
    itens: { type: [itemPedidoEsquema], required: true },
    tipo: { type: String, enum: TIPOS_ENTREGA, required: true },
    endereco: { type: enderecoEsquema, default: null },
    subtotal: inteiro,
    desconto: { ...inteiro, default: 0 },
    // Etapa 5.
    cupom: { type: cupomEsquema, default: null },
    taxaEntrega: inteiro,
    // Taxa por raio (B84): pedido anterior, sem o campo, é lido como `null` (sem migração).
    calculoEntrega: { type: calculoEntregaEsquema, default: null },
    total: inteiro,
    formaPagamento: { type: String, enum: FORMAS_PAGAMENTO, required: true },
    trocoPara: { type: Number, default: null },
    status,
    historicoStatus: { type: [historicoEsquema], required: true },
    concluidoEm: { type: Date, default: null },
    // Etapa 4.
    entregador: { type: entregadorEsquema, default: null },
    motivoCancelamento: textoOpcional,
    // rc.3 (RF37, seção 5.1): documento antigo, sem os campos, é lido como `null` (sem migração).
    origemCancelamento: {
      type: String,
      enum: [...ORIGENS_CANCELAMENTO, null],
      default: null,
    },
    canceladoEm: { type: Date, default: null },
    prazoAceiteMinutos: { type: Number, default: null },
    limiteAceiteEm: { type: Date, default: null },
    previsaoEm: { type: Date, default: null },
    tokenAcompanhamento: texto,
    chaveIdempotencia: texto,
  },
  {
    collection: COLECAO_PEDIDOS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

/** Os cinco índices da etapa 2 (seção 4.10); os outros três entram com as suas etapas. */
pedidosEsquema.index({ tenantId: 1, numero: 1 }, { unique: true });
pedidosEsquema.index({ tenantId: 1, chaveIdempotencia: 1 }, { unique: true });
pedidosEsquema.index({ tenantId: 1, tokenAcompanhamento: 1 }, { unique: true });
pedidosEsquema.index({ tenantId: 1, status: 1, criadoEm: -1 });
pedidosEsquema.index({ tenantId: 1, concluidoEm: -1 });
/** Varredura do cancelamento automático, de todas as lojas (RF37, seção 5.7). */
pedidosEsquema.index({ status: 1, limiteAceiteEm: 1 });
/** Histórico de pedidos do cliente (RF13). */
pedidosEsquema.index({ tenantId: 1, clienteId: 1, criadoEm: -1, _id: -1 });
/** Lista de cancelados automaticamente de hoje (RF38). */
pedidosEsquema.index({ tenantId: 1, origemCancelamento: 1, canceladoEm: -1 });
pedidosEsquema.index({
  tenantId: 1,
  'entregador.entregadorId': 1,
  concluidoEm: -1,
});
