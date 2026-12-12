import { Logger } from '@nestjs/common';

import type { Coordenadas } from '../../../../contratos';
import type { MedicaoRota } from '../../aplicacao/portas/medicao-rota.porta';
import { ProvedorGeoapify } from './provedor-geoapify';
import { converterRota } from './respostas-geoapify';

const registro = new Logger('MedicaoRotaGeoapify');

const ponto = ({ latitude, longitude }: Coordenadas): string =>
  `${latitude},${longitude}`;

/** Distância de rota de carro pelo Geoapify (S6-5, S6-15). Nunca lança e nunca registra coordenada, URL nem chave. */
export class MedicaoRotaGeoapify
  extends ProvedorGeoapify
  implements MedicaoRota
{
  async distanciaMetros(
    origem: Coordenadas,
    destino: Coordenadas,
  ): Promise<number | null> {
    const corpo = await this.chamar(
      'Rota',
      '/v1/routing',
      [
        ['waypoints', `${ponto(origem)}|${ponto(destino)}`],
        ['mode', 'drive'],
        ['units', 'metric'],
      ],
      registro,
    );
    return corpo === null ? null : converterRota(corpo);
  }
}
