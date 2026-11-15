import {
  COR_PRINCIPAL_PADRAO,
  type EnderecoLoja,
  type HorariosSemana,
  type Slug,
  type Telefone,
} from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';

/** Situação comercial da loja (seção 6 dos requisitos). */
export type SituacaoLoja = 'teste' | 'ativa' | 'inadimplente' | 'bloqueada';

/**
 * Loja (tenant), com os campos usados até a fatia B5. Os campos das fatias e etapas seguintes
 * (logo, pausa, WhatsApp, Mercado Pago) ganham o padrão no esquema do banco.
 */
export interface Loja {
  readonly id: TenantId;
  readonly nome: string;
  readonly slug: Slug;
  readonly corPrincipal: string;
  readonly situacao: SituacaoLoja;
  readonly horarios: HorariosSemana;
  /** `null` até o lojista preencher os dados da loja. */
  readonly telefone: Telefone | null;
  /** `null` até o lojista preencher os dados da loja. */
  readonly endereco: EnderecoLoja | null;
}

/** O que o lojista altera pelo painel. O slug não muda depois do cadastro (RF21). */
export type AlteracoesLoja = Partial<
  Pick<Loja, 'nome' | 'telefone' | 'endereco' | 'horarios' | 'corPrincipal'>
>;

export type LojaNova = Omit<Loja, 'id'>;

export interface DadosLojaNova {
  readonly nome: string;
  readonly slug: Slug;
}

/**
 * Loja recém-cadastrada: em teste, horários vazios (portanto fechada), cor padrão, sem telefone
 * nem endereço (ARQUITETURA.md, 12.1).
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
    situacao: 'teste',
    horarios,
    telefone: null,
    endereco: null,
  };
}
