import type { MotivoIndisponibilidade } from '../../../contratos';
import { lojaAbertaEm, proximaAbertura } from './horario-funcionamento';
import type { Loja } from './loja';

/**
 * Se a loja recebe pedidos em um instante (RF20, RF24; ARQUITETURA.md, seção 11.8). Só o motivo
 * `fechada` pode ter próxima abertura: a pausa e a falta de endereço não têm hora para acabar.
 */
export type DisponibilidadeParaPedidos =
  | {
      readonly recebendoPedidos: true;
      readonly motivoIndisponibilidade: null;
      readonly proximaAberturaEm: null;
    }
  | {
      readonly recebendoPedidos: false;
      readonly motivoIndisponibilidade: Exclude<
        MotivoIndisponibilidade,
        'fechada'
      >;
      readonly proximaAberturaEm: null;
    }
  | {
      readonly recebendoPedidos: false;
      readonly motivoIndisponibilidade: 'fechada';
      /** `null` quando a loja não tem nenhuma faixa de horário. */
      readonly proximaAberturaEm: Date | null;
    };

const RECEBENDO: DisponibilidadeParaPedidos = {
  recebendoPedidos: true,
  motivoIndisponibilidade: null,
  proximaAberturaEm: null,
};

function semHoraParaAcabar(
  motivo: Exclude<MotivoIndisponibilidade, 'fechada'>,
): DisponibilidadeParaPedidos {
  return {
    recebendoPedidos: false,
    motivoIndisponibilidade: motivo,
    proximaAberturaEm: null,
  };
}

/**
 * Única fonte de `recebendoPedidos`, no cardápio público e na criação do pedido. Recebe pedidos
 * a loja não bloqueada (RF14, RF33), com endereço (E2-9), dentro do horário (RF23) e sem pausa
 * (RF24); `inadimplente` recebe normalmente (E6-1 (a)). Quando mais de um motivo vale, `bloqueada`
 * vence `sem_endereco` (seção 2.10 do back-end), que vence `pausada`, que vence `fechada`
 * (ARQUITETURA.md, seção 12.1).
 */
export function disponibilidadeParaPedidos(
  loja: Pick<Loja, 'endereco' | 'pausada' | 'horarios' | 'situacao'>,
  instante: Date,
): DisponibilidadeParaPedidos {
  if (loja.situacao === 'bloqueada') return semHoraParaAcabar('bloqueada');
  if (loja.endereco === null) return semHoraParaAcabar('sem_endereco');
  if (loja.pausada) return semHoraParaAcabar('pausada');
  if (lojaAbertaEm(loja.horarios, instante)) return RECEBENDO;
  return {
    recebendoPedidos: false,
    motivoIndisponibilidade: 'fechada',
    proximaAberturaEm: proximaAbertura(loja.horarios, instante),
  };
}
