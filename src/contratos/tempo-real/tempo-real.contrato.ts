/**
 * Etapa 2 - Tempo real (Socket.io): Kanban do lojista (RF09) e página de acompanhamento (RF17).
 *
 * Formato e regras gerais em `comum/tempo-real.ts`. Resumo:
 * - Servidor Socket.io no caminho `CAMINHO_TEMPO_REAL`, com dois canais (namespaces): `/painel` e `/acompanhamento`.
 * - A sala é escolhida pelo servidor a partir da autenticação do handshake; o cliente nunca informa
 *   `tenantId` nem sala (RNF08).
 * - Os eventos só avisam. A cada conexão e reconexão o cliente chama a rota HTTP de leitura
 *   (`rotaListarPedidosPainel` ou `rotaObterPedidoAcompanhamento`), que é a fonte da verdade.
 * - Na etapa 2 só o servidor emite eventos.
 * - Etapa 4: o canal `/painel` ganha `whatsapp:atualizado` (RF30), lido de novo por `rotaObterWhatsapp`.
 * - rc.3: o canal `/painel` ganha `pedido:cancelado_automaticamente` (RF38). A conexão pertence à sessão do token
 *   (`sid`); quando essa sessão é encerrada (troca de senha, RF39, resposta R3-8 (b)), o servidor desconecta.
 */
import { z } from 'zod';

import { formatoSlugSchema } from '../comum/primitivos';
import type { DefinicaoCanalTempoReal, DefinicaoEventoTempoReal } from '../comum/tempo-real';
import {
  pedidoPainelSchema,
  pedidoPublicoSchema,
  tokenAcompanhamentoSchema,
} from '../pedidos/pedidos.contrato';
import { codigoQrWhatsappSchema, conexaoWhatsappSchema } from '../whatsapp/whatsapp.contrato';

// ---------------------------------------------------------------------------
// Canais
// ---------------------------------------------------------------------------

export const autenticacaoCanalPainelSchema = z.object({
  /** O token de acesso atual da sessão do lojista (o mesmo do `Authorization: Bearer`). */
  tokenAcesso: z.string().min(1),
});
export type AutenticacaoCanalPainel = z.infer<typeof autenticacaoCanalPainelSchema>;

export const canalPainel = {
  namespace: '/painel',
  descricao:
    'Painel do lojista (RF09). O servidor valida o token de acesso (papel lojista) e põe a conexão na sala da ' +
    'loja do token (RNF08: o tenant vem da sessão). Quando o token expira, o servidor desconecta (RNF08: sessão de ' +
    'curta duração); o cliente renova a sessão e reconecta com o token novo (o `auth` do cliente é uma função que ' +
    'lê o token atual).',
  autenticacao: autenticacaoCanalPainelSchema,
  sala: 'loja:<tenantId>',
  errosConexao: ['VALIDACAO', 'NAO_AUTENTICADO', 'ACESSO_NEGADO'],
} as const satisfies DefinicaoCanalTempoReal;

export const autenticacaoCanalAcompanhamentoSchema = z.object({
  slug: formatoSlugSchema,
  tokenAcompanhamento: tokenAcompanhamentoSchema,
});
export type AutenticacaoCanalAcompanhamento = z.infer<typeof autenticacaoCanalAcompanhamentoSchema>;

export const canalAcompanhamento = {
  namespace: '/acompanhamento',
  descricao:
    'Página de acompanhamento do cliente (RF17: atualizada sem recarregar). O servidor procura o pedido pelo token ' +
    'dentro da loja do slug, como `rotaObterPedidoAcompanhamento`, e põe a conexão na sala do pedido.',
  autenticacao: autenticacaoCanalAcompanhamentoSchema,
  sala: 'pedido:<pedidoId>',
  errosConexao: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'PEDIDO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoCanalTempoReal;

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------

export const cargaPedidoPainelSchema = z.object({ pedido: pedidoPainelSchema });
export type CargaPedidoPainel = z.infer<typeof cargaPedidoPainelSchema>;

export const cargaPedidoPublicoSchema = z.object({ pedido: pedidoPublicoSchema });
export type CargaPedidoPublico = z.infer<typeof cargaPedidoPublicoSchema>;

export const eventoPedidoRecebido = {
  nome: 'pedido:recebido',
  canal: '/painel',
  descricao:
    'Um pedido chegou ao status `novo` (RF09): com Dinheiro ou Cartão, logo depois de criado; com PIX (etapa 3), ' +
    'quando o pagamento é confirmado (seção 5.4: "dispara o alerta no painel"; RF10). O painel põe o pedido na ' +
    'coluna Novo e toca o alerta sonoro. Emitido uma vez por pedido, nunca na repetição idempotente da criação nem ' +
    'na notificação repetida do provedor (RNF10).',
  carga: cargaPedidoPainelSchema,
} as const satisfies DefinicaoEventoTempoReal;

export const eventoPedidoAtualizadoPainel = {
  nome: 'pedido:atualizado',
  canal: '/painel',
  descricao:
    'O status de um pedido mudou, pelo lojista ou pelo cliente cancelando (RF19). O painel troca o pedido pelo ' +
    'da carga, que já traz `acoes` recalculadas; pedido recusado ou cancelado sai das colunas (seção 5.1). ' +
    'Etapa 3: também quando o estorno de um PIX termina (`pagamento.pix.situacao` = `estornado` ou ' +
    '`estorno_falhou`, RF26) e quando um pedido PIX nunca pago é cancelado. Pedido que não está nas colunas não ' +
    'volta ao Kanban; com estorno, o painel atualiza a lista de estornos do dia (`rotaListarEstornosPix`) e, com ' +
    '`estornado` ou `estorno_falhou`, mostra o aviso do resultado (resposta E3-5 (b)). rc.3: também no ' +
    'cancelamento automático por falta de resposta (RF37), seguido de `pedido:cancelado_automaticamente`.',
  carga: cargaPedidoPainelSchema,
} as const satisfies DefinicaoEventoTempoReal;

export const eventoPedidoCanceladoAutomaticamente = {
  nome: 'pedido:cancelado_automaticamente',
  canal: '/painel',
  descricao:
    'rc.3, RF38: o pedido foi cancelado por falta de resposta da loja (RF37). Emitido uma vez por pedido, depois do ' +
    '`pedido:atualizado` da mesma mudança. O painel toca o alerta próprio (resposta R3-7 (b)), mostra o aviso e ' +
    'relê `rotaListarCanceladosAutomaticamente`. Não é emitido de novo quando o estorno do PIX termina (esse ' +
    'resultado vem só por `pedido:atualizado`).',
  carga: cargaPedidoPainelSchema,
} as const satisfies DefinicaoEventoTempoReal;

export const eventoPedidoAtualizadoAcompanhamento = {
  nome: 'pedido:atualizado',
  canal: '/acompanhamento',
  descricao:
    'O status do pedido mudou (RF17). A página troca o pedido pelo da carga, sem recarregar. Emitido junto com ' +
    '`eventoPedidoAtualizadoPainel`, para a mesma mudança. Etapa 3: também quando o PIX é confirmado ' +
    '(`aguardando_pagamento` → `novo`) ou expira (→ `cancelado`, seção 5.4).',
  carga: cargaPedidoPublicoSchema,
} as const satisfies DefinicaoEventoTempoReal;

// ---------------------------------------------------------------------------
// Etapa 4 - WhatsApp da loja (RF30)
// ---------------------------------------------------------------------------

export const cargaWhatsappAtualizadoSchema = z.object({
  conexao: conexaoWhatsappSchema,
  /** QR Code novo para ler; `null` quando o evento é só de mudança de situação. */
  codigoQr: codigoQrWhatsappSchema.nullable(),
});
export type CargaWhatsappAtualizado = z.infer<typeof cargaWhatsappAtualizadoSchema>;

export const eventoWhatsappAtualizado = {
  nome: 'whatsapp:atualizado',
  canal: '/painel',
  descricao:
    'Etapa 4 (RF30). A conexão do WhatsApp da loja mudou (conectou, caiu, o QR Code venceu) ou a Evolution API ' +
    'trocou o QR Code em `conectando`. Emitido só para a sala da loja. A tela de WhatsApp troca a situação pela ' +
    'da carga e, com `codigoQr`, mostra o QR Code novo; `caiuEm` preenchido é o alerta de queda. A cada ' +
    '(re)conexão do canal, quem mostra a situação relê `rotaObterWhatsapp`.',
  carga: cargaWhatsappAtualizadoSchema,
} as const satisfies DefinicaoEventoTempoReal;
