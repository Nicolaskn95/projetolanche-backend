import { EncerramentoPeloLojista } from '../encerramento-pelo-lojista';

/** O lojista recusa um pedido `novo` (RF26). Sem estorno na etapa 2. */
export class RecusarPedido extends EncerramentoPeloLojista {
  protected readonly destino = 'recusado';
}
