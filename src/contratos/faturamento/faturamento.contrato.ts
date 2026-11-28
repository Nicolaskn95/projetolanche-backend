/**
 * Etapa 5 - Faturamento, quantidade de pedidos e ticket médio do painel (RF13: "visão de faturamento
 * diário/mensal, quantidade de pedidos, ticket médio ... Pedidos cancelados e recusados não entram no
 * faturamento"; aceite do RF13: "faturamento e ticket médio batem com a soma dos pedidos concluídos do período").
 *
 * Respostas do dono em 28/11 (ARQUITETURA.md, seção 12.9):
 * - E5-2 (a): entram só os pedidos `concluido`, cada um no dia da conclusão (`concluidoEm`); a quantidade de
 *   pedidos conta os mesmos pedidos.
 * - E5-3 (c): o faturamento soma o `total` do pedido (subtotal - desconto + taxa de entrega) e a soma das taxas
 *   de entrega aparece à parte (`taxasEntrega`, que já está dentro de `faturamento`).
 * - E5-4 (a): o lojista escolhe um mês (o atual por padrão) e vê o total do mês e uma linha por dia daquele mês,
 *   cada uma com faturamento, quantidade de pedidos e ticket médio.
 *
 * Dias e meses no fuso `FUSO_HORARIO_PADRAO`. Regras completas: ARQUITETURA.md, seção 11.31
 * (arquitetura/contratos-etapa-5.md).
 */
import { z } from 'zod';

import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Período (resposta E5-4 (a))
// ---------------------------------------------------------------------------

/**
 * Mês civil no formato `AAAA-MM`, no fuso `FUSO_HORARIO_PADRAO` (é o valor de um `<input type="month">`). Anos de
 * 2000 a 2099 (teto de sanidade, suposição, seção 12.1).
 */
export const mesFaturamentoSchema = z
  .string()
  .regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Mês inválido. Use o formato AAAA-MM.');
export type MesFaturamento = z.infer<typeof mesFaturamentoSchema>;

/** Dia civil `AAAA-MM-DD` no fuso `FUSO_HORARIO_PADRAO`. */
export const diaFaturamentoSchema = z.iso.date();
export type DiaFaturamento = z.infer<typeof diaFaturamentoSchema>;

export const obterFaturamentoEntradaSchema = z.object({
  /** Sem `mes`, o mês atual no fuso `FUSO_HORARIO_PADRAO`, calculado pelo servidor (resposta E5-4 (a)). */
  mes: mesFaturamentoSchema.optional(),
});
export type ObterFaturamentoEntrada = z.infer<typeof obterFaturamentoEntradaSchema>;

// ---------------------------------------------------------------------------
// Números (respostas E5-2 (a) e E5-3 (c))
// ---------------------------------------------------------------------------

/**
 * Soma de valores em centavos. Sem o teto de `centavosSchema` (R$ 100.000,00), que vale para um valor só: a soma de
 * um mês pode passar dele.
 */
export const somaCentavosSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export type SomaCentavos = z.infer<typeof somaCentavosSchema>;

export const numerosFaturamentoSchema = z.object({
  /** Soma do `total` (subtotal - desconto + taxa de entrega) dos pedidos que entram (respostas E5-2 (a) e E5-3 (c)). */
  faturamento: somaCentavosSchema,
  /** Soma de `taxaEntrega` dos mesmos pedidos; já está dentro de `faturamento` e é mostrada à parte (E5-3 (c)). */
  taxasEntrega: somaCentavosSchema,
  /** Quantidade dos mesmos pedidos (resposta E5-2 (a)). */
  quantidadePedidos: z.number().int().min(0),
  /**
   * `Math.floor(faturamento / quantidadePedidos)`, em centavos, arredondado para baixo (suposição, seção 12.1);
   * `0` quando `quantidadePedidos` é 0.
   */
  ticketMedio: somaCentavosSchema,
});
export type NumerosFaturamento = z.infer<typeof numerosFaturamentoSchema>;

export const faturamentoDiaSchema = numerosFaturamentoSchema.extend({
  dia: diaFaturamentoSchema,
});
export type FaturamentoDia = z.infer<typeof faturamentoDiaSchema>;

export const faturamentoMesSchema = z.object({
  /** O mês pedido, ou o atual quando a consulta veio sem `mes`. */
  mes: mesFaturamentoSchema,
  /** Números do mês inteiro (os `ticketMedio` dos dias não são somados: o do mês é faturamento ÷ quantidade do mês). */
  totalMes: numerosFaturamentoSchema,
  /**
   * Uma linha por dia do mês (28 a 31), do dia 1 ao último, inclusive os dias sem pedido e os ainda por vir, com
   * zero (resposta E5-4 (a): "uma linha por dia daquele mês").
   */
  dias: z.array(faturamentoDiaSchema).min(28).max(31),
});
export type FaturamentoMes = z.infer<typeof faturamentoMesSchema>;

// ---------------------------------------------------------------------------
// Rota (RF13)
// ---------------------------------------------------------------------------

export const rotaObterFaturamentoMes = {
  metodo: 'GET',
  caminho: '/api/painel/faturamento',
  acesso: 'lojista',
  descricao:
    'Faturamento, taxas de entrega, quantidade de pedidos e ticket médio da loja no mês `mes` (`AAAA-MM`; sem ' +
    '`mes`, o mês atual), com o total do mês e uma linha por dia (RF13, respostas E5-2 (a), E5-3 (c) e E5-4 (a)). ' +
    'Entram só os pedidos `concluido`, no dia de `concluidoEm` no fuso `FUSO_HORARIO_PADRAO`; recusados, ' +
    'cancelados e pedidos ainda em andamento não entram. O faturamento soma o `total` de cada pedido.',
  entrada: { consulta: obterFaturamentoEntradaSchema },
  saida: { status: 200, corpo: faturamentoMesSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;
