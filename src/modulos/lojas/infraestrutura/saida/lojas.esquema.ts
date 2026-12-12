import { Schema } from 'mongoose';

import {
  COR_PRINCIPAL_PADRAO,
  FAIXAS_ACEITE_PADRAO,
  PRAZO_ACEITE_PADRAO_MINUTOS,
  ESTILO_CABECALHO_PADRAO,
  ESTILOS_CABECALHO,
  type EstiloCabecalho,
  PADRAO_FUNDO_PADRAO,
  PADROES_FUNDO,
  type PadraoFundo,
  DIAS_SEMANA,
  MODO_ENTREGA_PADRAO,
  MODOS_ENTREGA,
  type Coordenadas,
  type FaixaDistancia,
  type ModoEntrega,
  PROVEDORES_PIX,
  type EnderecoLoja,
  type HorariosSemana,
} from '../../../../contratos';
import type { ConexaoPix } from '../../dominio/conexao-pix';
import type { SituacaoLoja } from '../../dominio/loja';

/** Coleção `lojas` (ARQUITETURA-BANCO.md, seção 4.2). O `_id` da loja é o tenantId. */
export const MODELO_LOJAS = 'Loja';
export const COLECAO_LOJAS = 'lojas';

export interface DocumentoLoja {
  nome: string;
  slug: string;
  logoChave: string | null;
  corPrincipal: string;
  padraoFundo: PadraoFundo;
  estiloCabecalho: EstiloCabecalho;
  capaChave: string | null;
  telefone: string | null;
  endereco: EnderecoLoja | null;
  horarios: HorariosSemana;
  pausada: boolean;
  pedidoMinimo: number;
  tempoEstimadoEntregaMinutos: number | null;
  tempoEstimadoRetiradaMinutos: number | null;
  prazoAceiteMinutos: number;
  faixasAceite: { percentualAmarelo: number; percentualVermelho: number };
  modoEntrega: ModoEntrega;
  pontoLoja: Coordenadas | null;
  faixasDistancia: FaixaDistancia[];
  provedorPix: ConexaoPix | null;
  whatsapp: {
    instancia: string | null;
    situacao: 'desconectado' | 'conectando' | 'conectado';
    numero: string | null;
    conectadoEm: Date | null;
    caiuEm: Date | null;
    tokenWebhookHash: string | null;
    atualizadoEm: Date | null;
  };
  situacao: SituacaoLoja;
  bloqueadaPeloSuperAdmin?: boolean;
  motivoBloqueio: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

const faixaHorarioEsquema = new Schema(
  {
    abertura: { type: String, required: true },
    fechamento: { type: String, required: true },
  },
  { _id: false },
);

const horariosEsquema = new Schema(
  Object.fromEntries(
    DIAS_SEMANA.map((dia) => [
      dia,
      { type: [faixaHorarioEsquema], default: [] },
    ]),
  ),
  { _id: false },
);

const textoOpcional = { type: String, default: null };
const textoObrigatorio = { type: String, required: true };

const enderecoEsquema = new Schema<EnderecoLoja>(
  {
    cep: textoObrigatorio,
    logradouro: textoObrigatorio,
    numero: textoObrigatorio,
    complemento: textoOpcional,
    bairro: textoObrigatorio,
    cidade: textoObrigatorio,
    uf: textoObrigatorio,
  },
  { _id: false },
);
const pontoLojaEsquema = new Schema<Coordenadas>(
  {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  { _id: false },
);
const faixaDistanciaEsquema = new Schema<FaixaDistancia>(
  {
    tetoMetros: { type: Number, required: true },
    taxa: { type: Number, required: true },
  },
  { _id: false },
);
const provedorPixEsquema = new Schema<
  ConexaoPix & { pedidosGravados?: number }
>(
  {
    provedor: { type: String, enum: PROVEDORES_PIX, required: true },
    idConta: textoObrigatorio,
    tokenAcessoCifrado: textoObrigatorio,
    tokenRenovacaoCifrado: textoObrigatorio,
    expiraEm: { type: Date, required: true },
    conectadoEm: { type: Date, required: true },
    credenciaisRecusadasEm: { type: Date, default: null },
    /** Só o `$inc` de cada pedido PIX o cria (seção 11.15); sem ele no esquema, o Mongoose descarta o `$inc`. */
    pedidosGravados: { type: Number },
  },
  { _id: false },
);
const faixasAceiteEsquema = new Schema(
  { percentualAmarelo: { type: Number }, percentualVermelho: { type: Number } },
  { _id: false },
);
const inteiroOpcional = { type: Number, default: null };

export const lojasEsquema = new Schema<DocumentoLoja>(
  {
    nome: { type: String, required: true },
    slug: { type: String, required: true },
    logoChave: textoOpcional,
    corPrincipal: {
      type: String,
      required: true,
      default: COR_PRINCIPAL_PADRAO,
    },
    padraoFundo: {
      type: String,
      enum: PADROES_FUNDO,
      required: true,
      default: PADRAO_FUNDO_PADRAO,
    },
    estiloCabecalho: {
      type: String,
      enum: ESTILOS_CABECALHO,
      required: true,
      default: ESTILO_CABECALHO_PADRAO,
    },
    capaChave: textoOpcional,
    telefone: textoOpcional,
    endereco: { type: enderecoEsquema, default: null },
    horarios: { type: horariosEsquema, required: true },
    pausada: { type: Boolean, required: true, default: false },
    pedidoMinimo: { type: Number, required: true, default: 0 },
    tempoEstimadoEntregaMinutos: inteiroOpcional,
    tempoEstimadoRetiradaMinutos: inteiroOpcional,
    // RF37 e item 14 da rc.3: documento antigo, sem o campo, é lido com o padrão (sem migração).
    prazoAceiteMinutos: {
      type: Number,
      required: true,
      default: PRAZO_ACEITE_PADRAO_MINUTOS,
    },
    faixasAceite: {
      type: faixasAceiteEsquema,
      required: true,
      default: () => ({ ...FAIXAS_ACEITE_PADRAO }),
    },
    // RF11 (taxa por raio): documento antigo, sem os campos, é lido com o padrão (sem migração).
    modoEntrega: {
      type: String,
      enum: MODOS_ENTREGA,
      required: true,
      default: MODO_ENTREGA_PADRAO,
    },
    pontoLoja: { type: pontoLojaEsquema, default: null },
    faixasDistancia: { type: [faixaDistanciaEsquema], default: [] },
    provedorPix: { type: provedorPixEsquema, default: null },
    // Etapa 4 (RF30): os campos que lojas antigas não têm são lidos como `null`, sem migração.
    whatsapp: {
      instancia: textoOpcional,
      situacao: {
        type: String,
        enum: ['desconectado', 'conectando', 'conectado'],
        default: 'desconectado',
      },
      numero: textoOpcional,
      conectadoEm: { type: Date, default: null },
      caiuEm: { type: Date, default: null },
      tokenWebhookHash: textoOpcional,
      atualizadoEm: { type: Date, default: Date.now },
    },
    situacao: {
      type: String,
      enum: ['teste', 'ativa', 'inadimplente', 'bloqueada'],
      required: true,
    },
    bloqueadaPeloSuperAdmin: { type: Boolean, default: false },
    // Provisório, etapa 6.
    motivoBloqueio: textoOpcional,
  },
  {
    collection: COLECAO_LOJAS,
    timestamps: { createdAt: 'criadoEm', updatedAt: 'atualizadoEm' },
    versionKey: false,
  },
);

lojasEsquema.index({ slug: 1 }, { unique: true });
lojasEsquema.index({ situacao: 1 });
// Lista de lojas do Super Admin (seção 4.2, B49).
lojasEsquema.index({ criadoEm: -1, _id: -1 });
// Único só quando é texto: lojas sem token (ou com `null`) não colidem (seção 4.2).
lojasEsquema.index(
  { 'whatsapp.tokenWebhookHash': 1 },
  {
    unique: true,
    partialFilterExpression: {
      'whatsapp.tokenWebhookHash': { $type: 'string' },
    },
  },
);
lojasEsquema.index({ 'whatsapp.situacao': 1 });
