import {
  TRANSICOES_STATUS_PEDIDO,
  type AcoesPedidoPainel,
  type StatusPedido,
  type TipoEntrega,
} from '../../../contratos';

/**
 * Máquina de estados do pedido (seção 5.1; ARQUITETURA.md, seção 11.11), a partir de
 * TRANSICOES_STATUS_PEDIDO do contrato e das restrições por ator e por tipo:
 * - `saiu_para_entrega` só no Delivery; `pronto_para_retirada` só na Retirada.
 * - Lojista: avança, recusa só no `novo` e cancela de `confirmado` em diante (no `novo` só recusa, E2-4).
 * - Cliente (RF19): só cancela, e só em `aguardando_pagamento` ou `novo`.
 * - A saída de `aguardando_pagamento` para `novo` é do pagamento confirmado (etapa 3), não de um ator.
 */

/** Quem pede a mudança de status. */
export type Ator = 'lojista' | 'cliente';

/** Destinos que não são avanço: encerram o pedido sem concluí-lo. */
const ENCERRAMENTOS: readonly StatusPedido[] = ['recusado', 'cancelado'];

/** Status que só existem em um tipo de entrega. */
const SO_NO_TIPO: Partial<Record<StatusPedido, TipoEntrega>> = {
  saiu_para_entrega: 'delivery',
  pronto_para_retirada: 'retirada',
};

function cabeNoTipo(status: StatusPedido, tipo: TipoEntrega): boolean {
  const exigido = SO_NO_TIPO[status];
  return exigido === undefined || exigido === tipo;
}

/** O status seguinte do avanço pelo lojista; `null` quando não há avanço. */
export function proximoStatus(
  status: StatusPedido,
  tipo: TipoEntrega,
): StatusPedido | null {
  if (status === 'aguardando_pagamento') return null;
  const destinos: readonly StatusPedido[] = TRANSICOES_STATUS_PEDIDO[status];
  const [proximo = null] = destinos.filter(
    (destino) => !ENCERRAMENTOS.includes(destino) && cabeNoTipo(destino, tipo),
  );
  return proximo;
}

function lojistaPodeRecusar(status: StatusPedido): boolean {
  return status === 'novo';
}

function lojistaPodeCancelar(status: StatusPedido): boolean {
  const destinos: readonly StatusPedido[] = TRANSICOES_STATUS_PEDIDO[status];
  return !clientePodeCancelar(status) && destinos.includes('cancelado');
}

/** `pedidoPublicoSchema.podeCancelar` (RF19). */
export function clientePodeCancelar(status: StatusPedido): boolean {
  return status === 'aguardando_pagamento' || status === 'novo';
}

/** `pedidoPainelSchema.acoes`: o que o lojista pode fazer com o pedido agora. */
export function acoesDoLojista(
  status: StatusPedido,
  tipo: TipoEntrega,
): AcoesPedidoPainel {
  return {
    proximoStatus: proximoStatus(status, tipo),
    podeRecusar: lojistaPodeRecusar(status),
    podeCancelar: lojistaPodeCancelar(status),
  };
}

/** Se o ator pode levar um pedido do tipo de `atual` a `destino`. O mesmo status nunca é mudança. */
export function podeMudar(
  ator: Ator,
  tipo: TipoEntrega,
  atual: StatusPedido,
  destino: StatusPedido,
): boolean {
  if (ator === 'cliente') {
    return destino === 'cancelado' && clientePodeCancelar(atual);
  }
  if (destino === 'recusado') return lojistaPodeRecusar(atual);
  if (destino === 'cancelado') return lojistaPodeCancelar(atual);
  return destino === proximoStatus(atual, tipo);
}
