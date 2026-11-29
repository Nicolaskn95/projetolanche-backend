import { FUSO_HORARIO_PADRAO } from '../../../contratos';
import { mesmoDiaNoMesSeguinte } from '../../../compartilhado/tempo/mes-civil';
import type { Assinatura } from './assinatura';

/**
 * Início da cobrança ao assinar (E6-4 (a)): antes do fim do teste, a primeira cobrança é no fim do
 * teste (os dias grátis continuam); depois, `null` = cobrar na hora.
 */
export function inicioDaCobranca(fimTeste: Date, agora: Date): Date | null {
  return agora < fimTeste ? fimTeste : null;
}

/** O que fazer ao assinar, pela assinatura gravada (E6-6 (a)). */
export type PassoAoAssinar =
  | { readonly tipo: 'recusar' }
  /** `cancelarAntes`: a assinatura anterior no Mercado Pago, cancelada antes de criar a nova. */
  | { readonly tipo: 'criar'; readonly cancelarAntes: string | null };

const SITUACOES_A_SUBSTITUIR = new Set(['aguardando_autorizacao', 'pausada']);

/**
 * Com a assinatura `autorizada`, recusa (sem troca de plano pelo painel); pendente ou pausada é
 * cancelada antes, para a loja não ter duas cobranças mensais; cancelada ou sem assinatura, só cria.
 */
export function passoAoAssinar({
  situacao,
  idMercadoPago,
}: Pick<Assinatura, 'situacao' | 'idMercadoPago'>): PassoAoAssinar {
  if (situacao === 'autorizada') return { tipo: 'recusar' };
  const substitui = SITUACOES_A_SUBSTITUIR.has(situacao);
  return { tipo: 'criar', cancelarAntes: substitui ? idMercadoPago : null };
}

export interface NovoVencimento {
  readonly vencimentoEm: Date;
  /** `false`: o Mercado Pago não deu uma próxima cobrança posterior à paga (vai para o log). */
  readonly pelaProximaCobranca: boolean;
}

/**
 * Avanço do vencimento com pagamento aprovado (seção 11.36): a próxima cobrança relida no Mercado
 * Pago, quando posterior à cobrança paga; senão a data dela + 1 mês no fuso de São Paulo.
 */
export function novoVencimento(
  cobradaEm: Date,
  proximaCobrancaEm: Date | null,
): NovoVencimento {
  if (proximaCobrancaEm !== null && proximaCobrancaEm > cobradaEm) {
    return { vencimentoEm: proximaCobrancaEm, pelaProximaCobranca: true };
  }
  return {
    vencimentoEm: mesmoDiaNoMesSeguinte(cobradaEm, FUSO_HORARIO_PADRAO),
    pelaProximaCobranca: false,
  };
}
