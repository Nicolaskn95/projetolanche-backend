import type { Coordenadas } from '../../../../contratos';
import type { MedicaoRota } from '../../aplicacao/portas/medicao-rota.porta';

/** Sem provedor configurado (`ROTAS_URL` vazia): toda medição cai na Estimativa por contingência (p9). */
export class MedicaoRotaIndisponivel implements MedicaoRota {
  distanciaMetros(
    _origem: Coordenadas,
    _destino: Coordenadas,
  ): Promise<number | null> {
    return Promise.resolve(null);
  }
}
