import type { SalvarPlanoEntrada } from '../../../contratos';
import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

/**
 * Plano do SaaS (ARQUITETURA-BANCO.md, seção 4.13; RF31). Pertence à plataforma e não tem `tenantId`.
 * O valor mensal vem sempre do cadastro, nunca do código.
 */
export interface Plano {
  readonly id: string;
  readonly nome: string;
  /** Centavos inteiros. */
  readonly valorMensal: number;
  readonly ativo: boolean;
  /** Instante de cadastro em ISO 8601 UTC. */
  readonly criadoEm: string;
}

/** O que o Super Admin informa ao criar ou editar um plano (RF31). */
export type DadosPlano = SalvarPlanoEntrada;

export const planoNaoEncontrado = fabricaErro(
  'PLANO_NAO_ENCONTRADO',
  'Plano não encontrado.',
);

/** RF32: o lojista só assina um plano que existe e está ativo. */
export function planoParaAssinar(plano: Plano | null): Plano {
  if (plano === null || !plano.ativo) throw planoNaoEncontrado();
  return plano;
}
