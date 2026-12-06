/**
 * Etapa 2 - Pedidos no painel do lojista: Kanban (RF09) e recusa e cancelamento (RF26).
 * Etapa 3 - Estorno automático do PIX na recusa e no cancelamento (RF26, seção 5.4); pedido PIX só aparece
 * depois de pago (RF10).
 * Etapa 4 - Entregador atribuído no despacho (RF28) e mensagens de WhatsApp a cada mudança de status (RF07).
 * Etapa 5 - Recusa e cancelamento devolvem o uso do cupom do pedido (seção 5.5).
 * rc.3 - Cancelamento automático por falta de resposta (RF37) e lista de cancelados automaticamente (RF38);
 * plano em `etapas/pos-lancamento/` (B69 a B71).
 *
 * Todas as rotas daqui são do painel: os pedidos são sempre os da loja da sessão.
 * A mudança de status é atômica e condicionada ao status lido (ARQUITETURA.md, seção 11.11), para que só as
 * transições da seção 5.1 aconteçam mesmo com duas requisições ao mesmo tempo (RF09).
 * Toda mudança de status é registrada com data e hora (seção 5.1) e avisada em tempo real (tempo-real.contrato.ts).
 */
import { z } from 'zod';

import { idSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { pedidoPainelSchema, TAMANHO_MAXIMO_MOTIVO } from './pedidos.contrato';

export const listaPedidosPainelSchema = z.object({
  /**
   * Pedidos das colunas do Kanban (COLUNAS_KANBAN): `novo` a `saiu_para_entrega` / `pronto_para_retirada`, e os
   * `concluido` do dia, desde 00:00 no fuso `FUSO_HORARIO_PADRAO` (dúvida E2-3, ARQUITETURA.md, seção 12.4).
   * Nunca traz `aguardando_pagamento`, `recusado` nem `cancelado` (seção 5.1). Ordem: `criadoEm` crescente.
   */
  pedidos: z.array(pedidoPainelSchema),
});
export type ListaPedidosPainel = z.infer<typeof listaPedidosPainelSchema>;

/**
 * Etapa 3, resposta do dono à dúvida E3-5: (b) (ARQUITETURA.md, seções 11.19 e 12.7). Estornos de PIX do dia,
 * para o lojista ver o resultado do estorno (RF26: "mostra o resultado") mesmo com o painel fechado na hora.
 */
export const listaEstornosPixSchema = z.object({
  /**
   * Pedidos `recusado` ou `cancelado` com forma `pix` cujo pagamento está em `estorno_pendente`, `estornado` ou
   * `estorno_falhou` (inclusive o pagamento que chegou depois do cancelamento, seção 5.4), com o estorno pedido
   * desde 00:00 de hoje no fuso `FUSO_HORARIO_PADRAO` (`estornoSolicitadoEm`). A situação de cada estorno é
   * `pagamento.pix.situacao`. Ordem: estorno pedido mais recente primeiro.
   */
  pedidos: z.array(pedidoPainelSchema),
});
export type ListaEstornosPix = z.infer<typeof listaEstornosPixSchema>;

/**
 * rc.3, RF38 (resposta R3-6 (a) do dono, 06/12/2026; fatia B71): cancelados automaticamente de hoje.
 */
export const listaCanceladosAutomaticamenteSchema = z.object({
  /**
   * Pedidos com `origemCancelamento: 'falta_resposta'` (RF37), de qualquer forma de pagamento, com `canceladoEm`
   * desde 00:00 de hoje no fuso `FUSO_HORARIO_PADRAO` (o mesmo corte da coluna Concluído e dos estornos), do mais
   * recente ao mais antigo. Cancelados pelo lojista, pelo cliente ou pela expiração do PIX não entram (RF38). Os
   * pagos por PIX aparecem também em `rotaListarEstornosPix`.
   */
  pedidos: z.array(pedidoPainelSchema),
});
export type ListaCanceladosAutomaticamente = z.infer<typeof listaCanceladosAutomaticamenteSchema>;

/** Destinos do avanço pelo lojista. Recusa e cancelamento têm rotas próprias, por exigirem motivo (RF26). */
export const STATUS_AVANCO_PEDIDO = [
  'confirmado',
  'em_preparo',
  'saiu_para_entrega',
  'pronto_para_retirada',
  'concluido',
] as const;

export const avancarStatusPedidoEntradaSchema = z
  .object({
    /**
     * Status de destino, explícito: um toque duplo não avança duas casas, porque o segundo pedido de
     * transição encontra o pedido já no destino e é recusado (RF09, seção 5.1). É o `acoes.proximoStatus`.
     */
    status: z.enum(STATUS_AVANCO_PEDIDO),
    /**
     * Etapa 4 (RF28): entregador atribuído ao marcar "Saiu para Entrega". Opcional: ausente ou `null` despacha
     * sem entregador (aceite do RF28: "ao despachar com um motoboy atribuído"). Só aceito com
     * `status: 'saiu_para_entrega'`; com outro status e valor diferente de `null`, VALIDACAO.
     */
    entregadorId: idSchema.nullable().optional(),
  })
  .refine((entrada) => entrada.entregadorId == null || entrada.status === 'saiu_para_entrega', {
    message: 'O entregador só é escolhido ao marcar "Saiu para Entrega".',
    path: ['entregadorId'],
  });
export type AvancarStatusPedidoEntrada = z.infer<typeof avancarStatusPedidoEntradaSchema>;

/** Motivo enviado ao cliente (RF26). */
export const motivoPedidoEntradaSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, 'Informe o motivo para o cliente.')
    .max(TAMANHO_MAXIMO_MOTIVO, 'O motivo deve ter no máximo 200 caracteres.'),
});
export type MotivoPedidoEntrada = z.infer<typeof motivoPedidoEntradaSchema>;

export const parametrosPedidoPainelSchema = z.object({ pedidoId: idSchema });
export type ParametrosPedidoPainel = z.infer<typeof parametrosPedidoPainelSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaListarPedidosPainel = {
  metodo: 'GET',
  caminho: '/api/painel/pedidos',
  acesso: 'lojista',
  descricao:
    'Lista os pedidos do Kanban (RF09). A tela agrupa por COLUNAS_KANBAN. Chamada ao abrir a tela e a cada ' +
    '(re)conexão do tempo real, para não perder o que aconteceu com a conexão caída. A coluna Concluído traz os ' +
    'concluídos desde 00:00 de hoje no fuso de São Paulo.',
  entrada: {},
  saida: { status: 200, corpo: listaPedidosPainelSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaListarEstornosPix = {
  metodo: 'GET',
  caminho: '/api/painel/pedidos/estornos-pix',
  acesso: 'lojista',
  descricao:
    'Etapa 3 (RF26, resposta E3-5 (b)): lista os pedidos recusados e cancelados de hoje pagos por PIX, com a ' +
    'situação de cada estorno (`listaEstornosPixSchema`). Chamada ao abrir o Kanban e a cada (re)conexão do ' +
    'tempo real, junto com `rotaListarPedidosPainel`.',
  entrada: {},
  saida: { status: 200, corpo: listaEstornosPixSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaListarCanceladosAutomaticamente = {
  metodo: 'GET',
  caminho: '/api/painel/pedidos/cancelados-automaticamente',
  acesso: 'lojista',
  descricao:
    'rc.3, RF38: lista os pedidos de hoje cancelados por falta de resposta da loja (RF37), ' +
    '`listaCanceladosAutomaticamenteSchema`. Chamada ao abrir o Kanban, a cada (re)conexão do tempo real e a cada ' +
    '`pedido:cancelado_automaticamente`.',
  entrada: {},
  saida: { status: 200, corpo: listaCanceladosAutomaticamenteSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaAvancarStatusPedido = {
  metodo: 'POST',
  caminho: '/api/painel/pedidos/:pedidoId/status',
  acesso: 'lojista',
  descricao:
    'Avança o pedido para `status` (seção 5.1): novo→confirmado, confirmado→em_preparo, ' +
    'em_preparo→saiu_para_entrega (só Delivery) ou pronto_para_retirada (só Retirada), saiu/pronto→concluido. ' +
    'Ao confirmar, grava a previsão (RF17): instante da confirmação + tempo estimado da loja para o tipo. ' +
    'Qualquer outra transição, inclusive para o status em que o pedido já está, responde TRANSICAO_STATUS_INVALIDA ' +
    'com o status atual na mensagem; a tela relê a lista. Etapa 4: em `saiu_para_entrega`, `entregadorId` ' +
    'atribui um entregador ativo da loja (RF28; ENTREGADOR_NAO_ENCONTRADO para inexistente ou de outra loja, ' +
    'ENTREGADOR_INATIVO para desativado), que recebe a mensagem do despacho por WhatsApp. Cada mudança de status ' +
    'com mensagem na seção 5.1 agenda a mensagem ao cliente (RF07); falha no envio não muda a resposta (RNF04).',
  entrada: { parametros: parametrosPedidoPainelSchema, corpo: avancarStatusPedidoEntradaSchema },
  saida: { status: 200, corpo: pedidoPainelSchema },
  erros: [
    ...ERROS_ROTA_AUTENTICADA,
    'VALIDACAO',
    'PEDIDO_NAO_ENCONTRADO',
    'TRANSICAO_STATUS_INVALIDA',
    'ENTREGADOR_NAO_ENCONTRADO',
    'ENTREGADOR_INATIVO',
  ],
} as const satisfies DefinicaoRota;

export const rotaRecusarPedido = {
  metodo: 'POST',
  caminho: '/api/painel/pedidos/:pedidoId/recusa',
  acesso: 'lojista',
  descricao:
    'Recusa um pedido `novo` (RF26), com o motivo enviado ao cliente. Em outro status, TRANSICAO_STATUS_INVALIDA. ' +
    'Etapa 3: pedido pago por PIX tem o estorno integral pedido ao provedor automaticamente (RF26, seção 5.4); a ' +
    'resposta já traz `pagamento.pix.situacao` = `estorno_pendente`, e o resultado chega depois pelo tempo real ' +
    '(ARQUITETURA.md, seção 11.19). Etapa 5: pedido com cupom devolve o uso na mesma transação (seção 5.5, ' +
    'ARQUITETURA.md, seção 11.29).',
  entrada: { parametros: parametrosPedidoPainelSchema, corpo: motivoPedidoEntradaSchema },
  saida: { status: 200, corpo: pedidoPainelSchema },
  erros: [
    ...ERROS_ROTA_AUTENTICADA,
    'VALIDACAO',
    'PEDIDO_NAO_ENCONTRADO',
    'TRANSICAO_STATUS_INVALIDA',
  ],
} as const satisfies DefinicaoRota;

export const rotaCancelarPedidoLoja = {
  metodo: 'POST',
  caminho: '/api/painel/pedidos/:pedidoId/cancelamento',
  acesso: 'lojista',
  descricao:
    'Cancela um pedido em andamento (RF26): de `confirmado` até `saiu_para_entrega` ou `pronto_para_retirada`, ' +
    'com o motivo enviado ao cliente. No `novo` o lojista só recusa (`rotaRecusarPedido`). Em outro status, ' +
    'TRANSICAO_STATUS_INVALIDA. Etapa 3: pedido pago por PIX tem o estorno integral pedido automaticamente, como ' +
    'em `rotaRecusarPedido` (RF26, seção 5.4). Etapa 5: pedido com cupom devolve o uso, como na recusa.',
  entrada: { parametros: parametrosPedidoPainelSchema, corpo: motivoPedidoEntradaSchema },
  saida: { status: 200, corpo: pedidoPainelSchema },
  erros: [
    ...ERROS_ROTA_AUTENTICADA,
    'VALIDACAO',
    'PEDIDO_NAO_ENCONTRADO',
    'TRANSICAO_STATUS_INVALIDA',
  ],
} as const satisfies DefinicaoRota;
