import type { StatusPedido } from '../../../contratos';
import { clienteNaoPodeCancelar } from './erros-pedido';
import { podeMudar } from './maquina-estados';
import type { MudancaStatus, PedidoNovo } from './pedido';

/** Motivo gravado no cancelamento pelo cliente: o status Cancelado leva motivo (seção 5.1). */
export const MOTIVO_CANCELAMENTO_CLIENTE = 'Cancelado pelo cliente.';

/** Campos gravados junto com o status, quando for o caso (ARQUITETURA.md, seção 11.11, passo 3). */
export type CamposDaMudanca = Partial<
  Pick<PedidoNovo, 'motivoCancelamento' | 'previsaoEm' | 'concluidoEm'>
>;

/**
 * Uma mudança de status já conferida pela máquina de estados. `de` é o status lido: a gravação
 * só vale se o pedido ainda estiver nele (atualização condicional, seção 11.11).
 */
export interface MudancaDeStatus {
  readonly de: StatusPedido;
  /** O registro com data e hora somado ao histórico (seção 5.1). */
  readonly registro: MudancaStatus;
  readonly campos: CamposDaMudanca;
}

/** O cliente cancela (RF19): só em `aguardando_pagamento` ou `novo`, com o motivo fixo. */
export function cancelamentoPeloCliente(
  pedido: Pick<PedidoNovo, 'status' | 'tipo'>,
  em: Date,
): MudancaDeStatus {
  if (!podeMudar('cliente', pedido.tipo, pedido.status, 'cancelado')) {
    throw clienteNaoPodeCancelar();
  }
  return {
    de: pedido.status,
    registro: { status: 'cancelado', em },
    campos: { motivoCancelamento: MOTIVO_CANCELAMENTO_CLIENTE },
  };
}

/** O pedido depois da mudança gravada: o status novo, os campos e um registro a mais no histórico. */
export function comMudanca<P extends PedidoNovo>(
  pedido: P,
  { registro, campos }: MudancaDeStatus,
): P {
  return {
    ...pedido,
    ...campos,
    status: registro.status,
    historicoStatus: [...pedido.historicoStatus, registro],
  };
}
