import type { Coordenadas } from '../../src/contratos';
import type { MedicaoRota } from '../../src/modulos/entregas/aplicacao/portas/medicao-rota.porta';

/** Medição de rota falsa: devolve `metros` fixos (`null` = indisponível); `chamadas` conta as consultas. */
export class MedicaoRotaFalsa implements MedicaoRota {
  chamadas = 0;
  metros: number | null = null;

  distanciaMetros(
    _origem: Coordenadas,
    _destino: Coordenadas,
  ): Promise<number | null> {
    this.chamadas += 1;
    return Promise.resolve(this.metros);
  }
}
