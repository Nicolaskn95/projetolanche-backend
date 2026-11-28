import {
  COR_PRINCIPAL_PADRAO,
  type Centavos,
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
  /** Conexão com o provedor PIX (RF29); `null` = não conectado. */
  readonly provedorPix: ConexaoPix | null;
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
    | 'pausada'
    | 'pedidoMinimo'
    | 'tempoEstimadoEntregaMinutos'
    | 'tempoEstimadoRetiradaMinutos'
  >
>;

export type LojaNova = Omit<Loja, 'id' | 'criadoEm'>;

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
    logoChave: null,
    situacao: 'teste',
    horarios,
    telefone: null,
    endereco: null,
    pausada: false,
    pedidoMinimo: 0,
    tempoEstimadoEntregaMinutos: null,
    tempoEstimadoRetiradaMinutos: null,
    provedorPix: null,
  };
}

/** Pasta dos arquivos de logo da loja: `<tenantId>/logo` (ARQUITETURA.md, seção 10). */
export function pastaLogo(tenantId: TenantId): string {
  return `${tenantId}/logo`;
}
