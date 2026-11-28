import type { StatusPedido } from '../../../contratos';
import { ErroAplicacao } from '../../../compartilhado/erros/erro-aplicacao';
import {
  mensagemDescontoMudou,
  type AvaliacaoCupom,
} from '../../cupons/dominio/cupom';

/** Cópia do cupom aplicado, gravada no pedido (ARQUITETURA-BANCO.md, seção 4.10). */
export interface CupomDoPedido {
  readonly cupomId: string;
  readonly codigo: string;
}

/** O desconto do pedido e o cupom que o deu; sem cupom, desconto 0. */
export interface DescontoDoPedido {
  readonly desconto: number;
  readonly cupom: CupomDoPedido | null;
}

export const SEM_CUPOM: DescontoDoPedido = { desconto: 0, cupom: null };

/** CUPOM_INVALIDO com o motivo na mensagem e no campo (seções 11.28 e 11.29). */
export function cupomInvalido(
  mensagem: string,
  campo: 'cupom.codigo' | 'cupom.descontoEsperado' = 'cupom.codigo',
): ErroAplicacao {
  return new ErroAplicacao('CUPOM_INVALIDO', mensagem, [{ campo, mensagem }]);
}

/**
 * Passo 6a da seção 11.29: cupom que não vale, ou desconto diferente do que o cliente viu (seção
 * 5.6: "o cliente vê exatamente o que mudou"), responde CUPOM_INVALIDO.
 */
export function descontoDoCupom(
  avaliacao: AvaliacaoCupom,
  descontoEsperado: number,
): DescontoDoPedido {
  if (avaliacao.tipo === 'invalido') throw cupomInvalido(avaliacao.mensagem);
  const { cupomId, codigo, desconto } = avaliacao;
  if (desconto !== descontoEsperado) {
    throw cupomInvalido(
      mensagemDescontoMudou(codigo, {
        esperado: descontoEsperado,
        calculado: desconto,
      }),
      'cupom.descontoEsperado',
    );
  }
  return { desconto, cupom: { cupomId, codigo } };
}

/**
 * Seção 5.5: o uso volta ao cupom quando o pedido vai a Recusado ou Cancelado; Concluído não
 * devolve. Devolve o cupom cujo uso volta, ou `null` quando não há o que devolver.
 */
export function usoADevolver(
  pedido: { readonly cupom: CupomDoPedido | null },
  destino: StatusPedido,
): CupomDoPedido | null {
  const encerra = destino === 'recusado' || destino === 'cancelado';
  return encerra ? pedido.cupom : null;
}
