import type { Coordenadas } from '../../../../contratos';

/**
 * Distância de rota de carro entre dois pontos, em metros (S6-5). `null` = indisponível: rede, tempo, cota, 5xx,
 * resposta ilegível ou sem rota entre os pontos. Nunca lança; coordenadas nunca em log (S6-6).
 */
export interface MedicaoRota {
  distanciaMetros(
    origem: Coordenadas,
    destino: Coordenadas,
  ): Promise<number | null>;
}

export const MEDICAO_ROTA = Symbol('MEDICAO_ROTA');
