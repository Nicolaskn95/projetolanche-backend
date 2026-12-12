import type { Coordenadas, OrigemMedicaoDistancia } from '../../../contratos';
import { taxaEntregaAlterada } from './erros-pedido';

/**
 * Fotografia do cálculo da entrega gravada no pedido (seção 4.10, RF16, p20): imutável depois da
 * criação, salvo o `pontoEntrega`, que sai na exclusão dos dados do cliente (RNF09, S6-6).
 */
export type CalculoEntrega =
  | {
      readonly modo: 'bairro';
      readonly bairro: string;
      readonly cidade: string;
      readonly distanciaMetros: null;
      readonly faixaTetoMetros: null;
      readonly origemMedicao: null;
      readonly pontoEntrega: null;
    }
  | {
      readonly modo: 'raio';
      readonly bairro: null;
      readonly cidade: null;
      readonly distanciaMetros: number;
      readonly faixaTetoMetros: number;
      readonly origemMedicao: OrigemMedicaoDistancia;
      readonly pontoEntrega: Coordenadas | null;
    };

/** A zona aplicada no modo bairro, com o texto que o lojista digitou. */
export interface ZonaAplicada {
  readonly taxa: number;
  readonly bairro: string;
  readonly cidade: string;
}

/** A medição aplicada no modo raio: a taxa da faixa e o que a distância mostrou. */
export interface MedicaoRaio {
  readonly taxa: number;
  readonly distanciaMetros: number;
  readonly faixaTetoMetros: number;
  readonly origemMedicao: OrigemMedicaoDistancia;
}

export function calculoPorBairro({
  bairro,
  cidade,
}: ZonaAplicada): CalculoEntrega {
  return {
    modo: 'bairro',
    bairro,
    cidade,
    distanciaMetros: null,
    faixaTetoMetros: null,
    origemMedicao: null,
    pontoEntrega: null,
  };
}

export function calculoPorRaio(
  { distanciaMetros, faixaTetoMetros, origemMedicao }: MedicaoRaio,
  pontoEntrega: Coordenadas,
): CalculoEntrega {
  return {
    modo: 'raio',
    bairro: null,
    cidade: null,
    distanciaMetros,
    faixaTetoMetros,
    origemMedicao,
    pontoEntrega,
  };
}

/** Seção 5.6, p23: a taxa que o cliente viu precisa ser a que o servidor calculou, nos dois modos. */
export function garantirTaxaEsperada(taxa: number, esperada: number): void {
  if (taxa !== esperada) throw taxaEntregaAlterada(esperada, taxa);
}
