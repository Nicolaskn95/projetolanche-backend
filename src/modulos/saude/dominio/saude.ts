import type { SaudeSaida, SituacaoSaude } from '../../../contratos';

/** Situação de cada dependência externa verificada pela rota de saúde. */
export interface SituacaoDependencias {
  readonly mongodb: SituacaoSaude;
  readonly redis: SituacaoSaude;
}

/**
 * Monta o relatório de saúde. A aplicação está operante por definição (ela respondeu);
 * a situação geral só é operante quando todas as dependências estão operantes.
 */
export function montarSaude(
  dependencias: SituacaoDependencias,
  instante: Date,
): SaudeSaida {
  const todasOperantes = Object.values(dependencias).every(
    (situacao) => situacao === 'operante',
  );
  return {
    situacao: todasOperantes ? 'operante' : 'inoperante',
    componentes: {
      aplicacao: { situacao: 'operante' },
      mongodb: { situacao: dependencias.mongodb },
      redis: { situacao: dependencias.redis },
    },
    verificadoEm: instante.toISOString(),
  };
}
