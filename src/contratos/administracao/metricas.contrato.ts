/**
 * Etapa 6, segunda versão - Métricas da plataforma (RF34: "lojas ativas, em teste e bloqueadas, receita mensal
 * recorrente e total de pedidos da plataforma"; aceite: "batem com a contagem real de lojas e pedidos").
 *
 * Resposta do dono à dúvida E6-10 (a) (ARQUITETURA.md, seção 12.10): um número por situação da loja da seção 6
 * (as quatro, que somam o total de lojas); receita = soma do valor mensal das assinaturas das lojas `ativa`; total
 * de pedidos = todos os pedidos já gravados, em qualquer status.
 *
 * Regras completas: ARQUITETURA.md, seção 11.39 (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { somaCentavosSchema } from '../faturamento/faturamento.contrato';

const quantidadeSchema = z.number().int().min(0);

export const lojasPorSituacaoSchema = z.object({
  /** Lojas com `situacao: 'teste'` (seção 6). */
  teste: quantidadeSchema,
  /** Lojas com `situacao: 'ativa'`. */
  ativa: quantidadeSchema,
  /** Lojas com `situacao: 'inadimplente'` (nos 3 dias de tolerância, E6-1 (a)). */
  inadimplente: quantidadeSchema,
  /** Lojas com `situacao: 'bloqueada'`, pela falta de pagamento ou pelo Super Admin. */
  bloqueada: quantidadeSchema,
  /** Todas as lojas da plataforma; igual à soma das quatro acima. */
  total: quantidadeSchema,
});
export type LojasPorSituacao = z.infer<typeof lojasPorSituacaoSchema>;

export const metricasPlataformaSchema = z.object({
  lojas: lojasPorSituacaoSchema,
  /**
   * Receita mensal recorrente, em centavos: soma do `valorMensal` gravado na assinatura de cada loja com
   * `situacao: 'ativa'` (E6-10 (a)). Lojas em teste, inadimplentes e bloqueadas não entram.
   */
  receitaMensalRecorrente: somaCentavosSchema,
  /** Todos os pedidos já gravados na plataforma, de todas as lojas e em qualquer status (E6-10 (a)). */
  totalPedidos: quantidadeSchema,
});
export type MetricasPlataforma = z.infer<typeof metricasPlataformaSchema>;

export const rotaObterMetricasPlataforma = {
  metodo: 'GET',
  caminho: '/api/admin/metricas',
  acesso: 'super_admin',
  descricao:
    'Devolve as métricas da plataforma (RF34, resposta E6-10 (a)): lojas por situação e o total, receita mensal ' +
    'recorrente e total de pedidos. Contadas no servidor na hora da consulta, sem cache, para baterem com a ' +
    'contagem real (aceite do RF34).',
  entrada: {},
  saida: { status: 200, corpo: metricasPlataformaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;
