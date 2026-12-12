import { Logger } from '@nestjs/common';

import type { Coordenadas } from '../../../../contratos';
import type { MedicaoRota } from '../../aplicacao/portas/medicao-rota.porta';
import { DecoradorComCache } from './cache-sem-falhar';

/** 1 h (S6-16). */
export const VALIDADE_CACHE_ROTA_SEGUNDOS = 3600;

const registro = new Logger('MedicaoRotaComCache');

const ponto = ({ latitude, longitude }: Coordenadas): string =>
  `${latitude.toFixed(5)},${longitude.toFixed(5)}`;

/** Cache curto da distância de rota (S6-16); vale para qualquer provedor. `null` nunca é guardado. Falha aberta. */
export class MedicaoRotaComCache
  extends DecoradorComCache<MedicaoRota>
  implements MedicaoRota
{
  async distanciaMetros(
    origem: Coordenadas,
    destino: Coordenadas,
  ): Promise<number | null> {
    const chave = `mapa:rota:${ponto(origem)}:${ponto(destino)}`;
    const texto = await this.semFalhar(this.cache.ler(chave), null, registro);
    const guardado = texto === null ? NaN : Number(texto);
    if (Number.isFinite(guardado) && guardado >= 0) return guardado;
    const metros = await this.interna.distanciaMetros(origem, destino);
    if (metros !== null)
      await this.semFalhar(
        this.cache.gravar(chave, String(metros), VALIDADE_CACHE_ROTA_SEGUNDOS),
        undefined,
        registro,
      );
    return metros;
  }
}
