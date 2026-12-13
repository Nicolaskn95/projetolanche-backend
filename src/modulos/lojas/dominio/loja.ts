import {
  COR_PRINCIPAL_PADRAO,
  FAIXAS_ACEITE_PADRAO,
  PRAZO_ACEITE_PADRAO_MINUTOS,
  ESTILO_CABECALHO_PADRAO,
  PADRAO_FUNDO_PADRAO,
  type EstiloCabecalho,
  type FaixasAceite,
  type PrazoAceiteMinutos,
  type PadraoFundo,
  MODO_ENTREGA_PADRAO,
  type Centavos,
  type Coordenadas,
  type FaixaDistancia,
  type ModoEntrega,
  type EnderecoLoja,
  type HorariosSemana,
  type Slug,
  type Telefone,
  type TempoEstimadoMinutos,
} from '../../../contratos';
import type { ConexaoPix } from './conexao-pix';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';

/** Situação comercial da loja (seção 6 dos requisitos). */
export type SituacaoLoja = 'teste' | 'ativa' | 'inadimplente' | 'bloqueada';

/**
 * Loja (tenant), com os campos usados até a fatia B12. Os campos das etapas seguintes
 * (WhatsApp) ganham o padrão no esquema do banco.
 */
export interface Loja {
  readonly id: TenantId;
  readonly nome: string;
  readonly slug: Slug;
  readonly corPrincipal: string;
  /** Padrão decorativo do fundo do cardápio (RF35). */
  readonly padraoFundo: PadraoFundo;
  /** Estilo do cabeçalho do cardápio (RF36). */
  readonly estiloCabecalho: EstiloCabecalho;
  /** Chave da foto de capa (RF36); `null` até o lojista enviar. */
  readonly capaChave: string | null;
  /** Chave do logo no armazenamento (RF12); `null` até o lojista enviar. A URL é montada na saída. */
  readonly logoChave: string | null;
  readonly situacao: SituacaoLoja;
  readonly horarios: HorariosSemana;
  /** `null` até o lojista preencher os dados da loja. */
  readonly telefone: Telefone | null;
  /** `null` até o lojista preencher os dados da loja. */
  readonly endereco: EnderecoLoja | null;
  /** Pausa manual do recebimento de pedidos, independente do horário (RF24). */
  readonly pausada: boolean;
  /** Mínimo do subtotal, em centavos (RF25); zero = sem mínimo. */
  readonly pedidoMinimo: Centavos;
  /** Minutos de 1 a 240 (RF25); `null` = não informado. */
  readonly tempoEstimadoEntregaMinutos: TempoEstimadoMinutos | null;
  /** Minutos de 1 a 240 (RF25); `null` = não informado. */
  readonly tempoEstimadoRetiradaMinutos: TempoEstimadoMinutos | null;
  /** Prazo de aceite em minutos, de 5 a 60 (RF37). */
  readonly prazoAceiteMinutos: PrazoAceiteMinutos;
  /** Faixas da coluna Novo do Kanban (item 14 da rc.3). */
  readonly faixasAceite: FaixasAceite;
  /** Modo de entrega ativo (RF11, p2); só a configuração dele vale para os pedidos (p14). */
  readonly modoEntrega: ModoEntrega;
  /** Ponto da loja (RF11, p11); `null` até o lojista confirmá-lo no mapa. */
  readonly pontoLoja: Coordenadas | null;
  /** Faixas de distância, em ordem crescente de teto; guardadas também no modo bairro (p14). */
  readonly faixasDistancia: readonly FaixaDistancia[];
  /** Conexão com o provedor PIX (RF29); `null` = não conectado. */
  readonly provedorPix: ConexaoPix | null;
  /** A loja tem o WhatsApp conectado (RF30): só então o cliente recebe mensagens do pedido (RNF09). */
  readonly whatsappConectado: boolean;
  /** Instante do cadastro: o teste grátis conta dele (RF32). */
  readonly criadoEm: Date;
}

/** O que o lojista altera pelo painel. O slug não muda depois do cadastro (RF21). */
export type AlteracoesLoja = Partial<
  Pick<
    Loja,
    | 'nome'
    | 'telefone'
    | 'endereco'
    | 'horarios'
    | 'corPrincipal'
    | 'padraoFundo'
    | 'estiloCabecalho'
    | 'pausada'
    | 'pedidoMinimo'
    | 'tempoEstimadoEntregaMinutos'
    | 'tempoEstimadoRetiradaMinutos'
    | 'prazoAceiteMinutos'
    | 'faixasAceite'
    | 'modoEntrega'
    | 'pontoLoja'
    | 'faixasDistancia'
  >
>;

export type LojaNova = Omit<Loja, 'id' | 'criadoEm' | 'whatsappConectado'>;

export interface DadosLojaNova {
  readonly nome: string;
  readonly slug: Slug;
}

/**
 * Loja recém-cadastrada: em teste, horários vazios (portanto fechada), cor padrão, sem logo,
 * telefone nem endereço (ARQUITETURA.md, 12.1); sem pausa, sem pedido mínimo e sem tempos
 * estimados (ARQUITETURA-BANCO.md, 4.2).
 */
export function novaLoja(dados: DadosLojaNova): LojaNova {
  const horarios: HorariosSemana = {
    domingo: [],
    segunda: [],
    terca: [],
    quarta: [],
    quinta: [],
    sexta: [],
    sabado: [],
  };
  return {
    nome: dados.nome,
    slug: dados.slug,
    corPrincipal: COR_PRINCIPAL_PADRAO,
    padraoFundo: PADRAO_FUNDO_PADRAO,
    estiloCabecalho: ESTILO_CABECALHO_PADRAO,
    capaChave: null,
    logoChave: null,
    situacao: 'teste',
    horarios,
    telefone: null,
    endereco: null,
    pausada: false,
    pedidoMinimo: 0,
    tempoEstimadoEntregaMinutos: null,
    tempoEstimadoRetiradaMinutos: null,
    prazoAceiteMinutos: PRAZO_ACEITE_PADRAO_MINUTOS,
    faixasAceite: FAIXAS_ACEITE_PADRAO,
    modoEntrega: MODO_ENTREGA_PADRAO,
    pontoLoja: null,
    faixasDistancia: [],
    provedorPix: null,
  };
}

/** Pasta dos arquivos de logo da loja: `<tenantId>/logo` (ARQUITETURA.md, seção 10). */
export function pastaLogo(tenantId: TenantId): string {
  return `${tenantId}/logo`;
}

/** Pasta dos arquivos de capa da loja: `<tenantId>/capa`. */
export function pastaCapa(tenantId: TenantId): string {
  return `${tenantId}/capa`;
}
