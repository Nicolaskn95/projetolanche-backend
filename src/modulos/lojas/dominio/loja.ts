import {
  COR_PRINCIPAL_PADRAO,
  type HorariosSemana,
  type Slug,
} from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';

/** Situação comercial da loja (seção 6 dos requisitos). */
export type SituacaoLoja = 'teste' | 'ativa' | 'inadimplente' | 'bloqueada';

/**
 * Loja (tenant), com os campos usados até a fatia B1. Os campos das fatias e etapas seguintes
 * (telefone, endereço, logo, pausa, WhatsApp, Mercado Pago) ganham o padrão no esquema do banco.
 */
export interface Loja {
  readonly id: TenantId;
  readonly nome: string;
  readonly slug: Slug;
  readonly corPrincipal: string;
  readonly situacao: SituacaoLoja;
  readonly horarios: HorariosSemana;
}

export type LojaNova = Omit<Loja, 'id'>;

export interface DadosLojaNova {
  readonly nome: string;
  readonly slug: Slug;
}

/** Loja recém-cadastrada: em teste, horários vazios (portanto fechada) e cor padrão (ARQUITETURA.md, 11.3). */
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
  };
}
