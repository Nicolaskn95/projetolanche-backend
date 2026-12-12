import type {
  CalculoEntregaRaio,
  Coordenadas,
  OrigemMedicaoDistancia,
} from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { ConfiguracaoEntregaLoja } from '../../../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import {
  estimativaContingencia,
  faixaDaDistancia,
  linhaRetaMetros,
} from '../../dominio/calculo-raio';
import { raioDe } from '../../dominio/entrega-raio';
import { lojaNoRaio, type LojaNoRaio } from '../loja-no-raio';
import type { MedicaoRota } from '../portas/medicao-rota.porta';

/** Resultado do cálculo; fora do raio não há taxa nem faixa (p22). */
export type ResultadoEntregaRaio =
  | {
      readonly situacao: 'atendido';
      readonly taxa: number;
      readonly distanciaMetros: number;
      readonly faixaTetoMetros: number;
      readonly origemMedicao: OrigemMedicaoDistancia;
    }
  | { readonly situacao: 'fora_do_raio' };

/** O que a rota pública expõe (contrato): só `situacao` e `taxa`; distância, faixa e origem ficam para o pedido. */
export function paraCalculoPublico(
  resultado: ResultadoEntregaRaio,
): CalculoEntregaRaio {
  return resultado.situacao === 'atendido'
    ? { situacao: 'atendido', taxa: resultado.taxa }
    : { situacao: 'fora_do_raio' };
}

const FORA_DO_RAIO: ResultadoEntregaRaio = { situacao: 'fora_do_raio' };

/**
 * Taxa e disponibilidade do Delivery por distância (RF05, RF20; p4, p9, p10, p15, p22). Linha reta acima do raio é
 * fora sem consultar a rota (S6-9); rota indisponível usa a Estimativa por contingência.
 */
export class CalcularEntregaRaio {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly configuracao: ConfiguracaoEntregaLoja,
    private readonly medicao: MedicaoRota,
    private readonly fatorContingencia: number,
  ) {}

  async calcular(
    slug: string,
    pontoEntrega: Coordenadas,
  ): Promise<ResultadoEntregaRaio> {
    const loja = await lojaNoRaio(this.resolucao, this.configuracao, slug);
    return this.calcularPara(loja, pontoEntrega);
  }

  /** Mesmo cálculo para quem já tem a loja (a criação do pedido, B84). */
  async calcularPara(
    { pontoLoja, faixas }: LojaNoRaio,
    pontoEntrega: Coordenadas,
  ): Promise<ResultadoEntregaRaio> {
    const linhaReta = linhaRetaMetros(pontoLoja, pontoEntrega);
    const raio = raioDe(faixas);
    if (raio === null || Math.round(linhaReta) > raio) return FORA_DO_RAIO;
    const medida = await this.medicao.distanciaMetros(pontoLoja, pontoEntrega);
    const distanciaMetros =
      medida === null
        ? estimativaContingencia(linhaReta, this.fatorContingencia)
        : medida;
    const origemMedicao = medida === null ? 'contingencia' : 'rota';
    const faixa = faixaDaDistancia(faixas, distanciaMetros);
    if (faixa === null) return FORA_DO_RAIO;
    return {
      situacao: 'atendido',
      taxa: faixa.taxa,
      distanciaMetros: Math.round(distanciaMetros),
      faixaTetoMetros: faixa.tetoMetros,
      origemMedicao,
    };
  }
}
