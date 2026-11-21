import { EncerramentoPeloLojista } from '../encerramento-pelo-lojista';

/** O lojista cancela um pedido em andamento, de `confirmado` em diante (RF26, E2-4). Sem estorno na etapa 2. */
export class CancelarPedidoLoja extends EncerramentoPeloLojista {
  protected readonly destino = 'cancelado';
}
