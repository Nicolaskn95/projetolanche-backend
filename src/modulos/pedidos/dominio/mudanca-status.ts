import {
  MOTIVO_CANCELAMENTO_FALTA_RESPOSTA,
  type AvancarStatusPedidoEntrada,
  type PrazoAceiteMinutos,
  type StatusPedido,
} from '../../../contratos';
import { clienteNaoPodeCancelar, transicaoInvalida } from './erros-pedido';
import { podeMudar } from './maquina-estados';
import type { MudancaStatus, PedidoNovo } from './pedido';
import { prazoDeAceiteDe } from './prazo-aceite';
import { previsaoDoPedido, type TemposEstimados } from './tempo-pedido';

/** Motivo gravado no cancelamento pelo cliente: o status Cancelado leva motivo (seção 5.1). */
export const MOTIVO_CANCELAMENTO_CLIENTE = 'Cancelado pelo cliente.';

/** Motivo gravado quando o PIX expira sem pagamento (seção 5.1: Cancelado por "PIX expirado"). */
export const MOTIVO_PIX_EXPIRADO =
  'O pagamento PIX não foi confirmado em 30 minutos.';

/** Campos gravados junto com o status, quando for o caso (ARQUITETURA.md, seção 11.11, passo 3). */
export type CamposDaMudanca = Partial<
  Pick<
    PedidoNovo,
    | 'motivoCancelamento'
    | 'origemCancelamento'
    | 'canceladoEm'
    | 'prazoAceiteMinutos'
    | 'limiteAceiteEm'
    | 'previsaoEm'
    | 'concluidoEm'
    | 'entregador'
  >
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
  /**
   * Só no cancelamento por falta de resposta: a gravação também exige `limiteAceiteEm` até este
   * instante (seção 5.7).
   */
  readonly limiteAceiteAte?: Date;
}

/** Seção 5.1: todo `cancelado` grava a origem e o instante na mesma atualização. */
function camposDoCancelamento(
  motivoCancelamento: string,
  origemCancelamento: NonNullable<CamposDaMudanca['origemCancelamento']>,
  em: Date,
): CamposDaMudanca {
  return { motivoCancelamento, origemCancelamento, canceladoEm: em };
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
    campos: camposDoCancelamento(MOTIVO_CANCELAMENTO_CLIENTE, 'cliente', em),
  };
}

/**
 * O pagamento PIX confirmado tira o pedido de `aguardando_pagamento` para `novo` (seção 5.4). Não
 * é um ator: a saída é do pagamento, e a gravação só vale se o pedido ainda estiver aguardando.
 */
export function confirmacaoDoPagamento(
  em: Date,
  prazoAceiteMinutos: PrazoAceiteMinutos,
): MudancaDeStatus {
  return {
    de: 'aguardando_pagamento',
    registro: { status: 'novo', em },
    campos: prazoDeAceiteDe(em, prazoAceiteMinutos),
  };
}

/**
 * O PIX expirou sem pagamento (seção 5.4): o pedido sai de `aguardando_pagamento` para `cancelado`
 * com o motivo fixo. Como a confirmação, não é um ator: a saída é do tempo.
 */
export function expiracaoDoPagamento(em: Date): MudancaDeStatus {
  return {
    de: 'aguardando_pagamento',
    registro: { status: 'cancelado', em },
    campos: camposDoCancelamento(MOTIVO_PIX_EXPIRADO, 'pix_expirado', em),
  };
}

/**
 * O prazo de aceite venceu com o pedido em `novo` (RF37, seção 5.7): `cancelado` com o motivo fixo e
 * a origem `falta_resposta`. Não é um ator: a saída é do tempo, e não olha horário, pausa nem bloqueio
 * da loja. `null` quando não há o que cancelar: outra ação tirou o pedido de `novo`, o limite ainda
 * não chegou ou o pedido entrou em `novo` sem prazo gravado (antes da rc.3, seção 12.13).
 */
export function cancelamentoPorFaltaDeResposta(
  pedido: Pick<PedidoNovo, 'status' | 'limiteAceiteEm'>,
  em: Date,
): MudancaDeStatus | null {
  const limite = pedido.limiteAceiteEm;
  if (pedido.status !== 'novo' || limite === null || limite > em) return null;
  return {
    de: 'novo',
    registro: { status: 'cancelado', em },
    campos: camposDoCancelamento(
      MOTIVO_CANCELAMENTO_FALTA_RESPOSTA,
      'falta_resposta',
      em,
    ),
    limiteAceiteAte: em,
  };
}

/** Destinos do avanço pelo lojista (`STATUS_AVANCO_PEDIDO`). */
export type DestinoAvanco = AvancarStatusPedidoEntrada['status'];

/** Destinos que encerram o pedido sem concluí-lo; o lojista informa o motivo (RF26). */
export type Encerramento = 'recusado' | 'cancelado';

type PedidoLido = Pick<PedidoNovo, 'status' | 'tipo'>;

function peloLojista(
  pedido: PedidoLido,
  destino: StatusPedido,
  em: Date,
  campos: CamposDaMudanca,
): MudancaDeStatus {
  if (!podeMudar('lojista', pedido.tipo, pedido.status, destino)) {
    throw transicaoInvalida(pedido.status);
  }
  return { de: pedido.status, registro: { status: destino, em }, campos };
}

function camposDoAvanco(
  destino: DestinoAvanco,
  em: Date,
  tipo: PedidoLido['tipo'],
  tempos: TemposEstimados,
): CamposDaMudanca {
  if (destino === 'confirmado') {
    return { previsaoEm: previsaoDoPedido(em, tipo, tempos) };
  }
  if (destino === 'concluido') return { concluidoEm: em };
  return {};
}

/**
 * O lojista avança o pedido (RF09). Confirmar grava a previsão com os tempos da loja lidos agora
 * (RF17, E2-2); concluir grava `concluidoEm` (coluna Concluído, E2-3).
 */
export function avancoPeloLojista(
  pedido: PedidoLido,
  destino: DestinoAvanco,
  em: Date,
  tempos: TemposEstimados,
): MudancaDeStatus {
  return peloLojista(
    pedido,
    destino,
    em,
    camposDoAvanco(destino, em, pedido.tipo, tempos),
  );
}

/** O lojista recusa (só no `novo`) ou cancela (de `confirmado` em diante), com o motivo (RF26, E2-4). */
export function encerramentoPeloLojista(
  pedido: PedidoLido,
  destino: Encerramento,
  motivo: string,
  em: Date,
): MudancaDeStatus {
  return peloLojista(
    pedido,
    destino,
    em,
    destino === 'cancelado'
      ? camposDoCancelamento(motivo, 'lojista', em)
      : { motivoCancelamento: motivo },
  );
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
