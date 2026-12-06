import type { Cep, ConsultaCepPainel } from '../../../../contratos';
import type { ConsultaCep } from '../../../entregas/aplicacao/portas/consulta-cep.porta';
import type { ResultadoCep } from '../../../entregas/dominio/resultado-cep';

/**
 * Converte o resultado interno da consulta de CEP no que o painel recebe (item 12 da rc.3). O
 * CEP sem bairro vira `encontrado` com `bairro: null`; a falha do serviço nunca é erro.
 */
export function paraConsultaCepPainel(
  resultado: ResultadoCep,
): ConsultaCepPainel {
  switch (resultado.situacao) {
    case 'com_bairro':
      return { situacao: 'encontrado', endereco: resultado.endereco };
    case 'sem_bairro':
      return {
        situacao: 'encontrado',
        endereco: { ...resultado.endereco, bairro: null },
      };
    default:
      return { situacao: resultado.situacao };
  }
}

/** Consulta de CEP para preencher o endereço da loja; não grava nada (RF23, RNF16). */
export class ConsultarCepPainel {
  constructor(private readonly ceps: ConsultaCep) {}

  async consultar(cep: Cep): Promise<ConsultaCepPainel> {
    return paraConsultaCepPainel(await this.ceps.consultar(cep));
  }
}
