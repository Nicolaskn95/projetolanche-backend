import type { StatusPedido } from '../../../contratos';
import { horaNoFuso } from './tempo-pedido';

/** O que o texto da mensagem usa, já lido do pedido e da loja (seção 11.24). */
export interface DadosDaMensagem {
  readonly loja: string;
  readonly numero: number;
  readonly link: string;
  readonly previsaoEm: Date | null;
  readonly motivoCancelamento: string | null;
}

type FraseDoStatus = (dados: DadosDaMensagem) => string;

/**
 * Os status que geram mensagem e a frase de cada um (seção 5.1: `aguardando_pagamento` e
 * `concluido` ficam de fora). Textos da seção 11.24, suposição da seção 12.1.
 */
const FRASES: Partial<Record<StatusPedido, FraseDoStatus>> = {
  novo: (d) => `${d.loja}: recebemos seu pedido #${d.numero}.`,
  confirmado: (d) =>
    `${d.loja}: pedido #${d.numero} confirmado.` +
    (d.previsaoEm === null ? '' : ` Previsão: ${horaNoFuso(d.previsaoEm)}.`),
  em_preparo: (d) => `${d.loja}: seu pedido #${d.numero} está em preparo.`,
  saiu_para_entrega: (d) =>
    `${d.loja}: seu pedido #${d.numero} saiu para entrega.`,
  pronto_para_retirada: (d) =>
    `${d.loja}: seu pedido #${d.numero} está pronto para retirada.`,
  recusado: (d) =>
    `${d.loja}: pedido #${d.numero} recusado.\nMotivo: ${d.motivoCancelamento}`,
  cancelado: (d) =>
    `${d.loja}: pedido #${d.numero} cancelado.\nMotivo: ${d.motivoCancelamento}`,
};

/** Este status gera mensagem ao cliente? (seção 5.1) */
export function statusTemMensagem(status: StatusPedido): boolean {
  return FRASES[status] !== undefined;
}

/** O texto da mensagem do `status` do job, com o link de acompanhamento (RF07). */
export function textoDaMensagemStatus(
  status: StatusPedido,
  dados: DadosDaMensagem,
): string {
  const frase = FRASES[status];
  if (frase === undefined) {
    throw new Error(`O status ${status} não tem mensagem.`);
  }
  return `${frase(dados)}\nAcompanhe: ${dados.link}`;
}

/** Link da página de acompanhamento do pedido (RF07, RF17). */
export function linkDoPedido(
  urlFrontend: string,
  slug: string,
  tokenAcompanhamento: string,
): string {
  return `${urlFrontend}/${slug}/pedidos/${tokenAcompanhamento}`;
}

/** O que o consumidor faz com o resultado do envio (seção 11.24, passo 3). */
export type DecisaoDoEnvio =
  'concluir' | 'informar' | 'avisar' | 'repetir' | 'nao_repetir';

const DECISOES: Record<
  | 'enviada'
  | 'sem_conexao'
  | 'numero_invalido'
  | 'indisponivel'
  | 'sem_confirmacao',
  DecisaoDoEnvio
> = {
  enviada: 'concluir',
  sem_conexao: 'informar',
  numero_invalido: 'avisar',
  indisponivel: 'repetir',
  sem_confirmacao: 'nao_repetir',
};

export function decisaoDoEnvio(
  resultado: keyof typeof DECISOES,
): DecisaoDoEnvio {
  return DECISOES[resultado];
}
