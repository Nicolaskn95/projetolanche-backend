/**
 * Etapa 4 - Conexão do WhatsApp da loja (RF30, RNF04) e o webhook da Evolution API.
 *
 * Cada loja conecta o próprio número lendo um QR Code no painel, numa instância própria da Evolution API
 * (RNF04: "uma instância isolada por lojista"). O painel mostra se o número está conectado e alerta quando
 * cair (RF30). Sem conexão, os pedidos funcionam normalmente e o cliente acompanha pela página do RF17: as
 * mensagens (RF07, RF28) simplesmente não saem, e falha no envio nunca impede o andamento do pedido (RNF04).
 *
 * O evento de tempo real `whatsapp:atualizado` está em `tempo-real/tempo-real.contrato.ts`.
 * Regras completas: ARQUITETURA.md, seções 11.21 a 11.23 e 11.26 (arquitetura/contratos-etapa-4.md).
 */
import { z } from 'zod';

import { dataHoraSchema } from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { confirmacaoWebhookSchema } from '../pagamentos/pagamentos.contrato';

// ---------------------------------------------------------------------------
// Aviso do RNF04
// ---------------------------------------------------------------------------

/**
 * Texto do risco de banimento, exibido na tela de conexão antes do QR Code (RNF04: "esse risco deve ser
 * informado a ele no momento da conexão"). Se o lojista precisa confirmar que leu é a dúvida E4-2
 * (ARQUITETURA.md, seção 12.8).
 */
export const AVISO_RISCO_WHATSAPP =
  'A conexão usa uma integração que não é a API oficial do WhatsApp (Meta). Existe o risco de o WhatsApp ' +
  'banir o número conectado, mesmo com uso correto.';

// ---------------------------------------------------------------------------
// Situação da conexão (RF30)
// ---------------------------------------------------------------------------

/**
 * - `desconectado`: sem número conectado (nunca conectou, o QR Code venceu sem leitura ou a conexão caiu).
 * - `conectando`: o QR Code foi gerado e aguarda a leitura pelo aparelho do lojista.
 * - `conectado`: o número está conectado; as mensagens do RF07 e do RF28 saem por ele.
 *
 * A queda (RF30: "alerta quando cair") é `caiuEm` preenchido, e não uma situação à parte: o alerta continua
 * enquanto o lojista lê um QR Code novo (`conectando`) e some quando volta a `conectado`.
 */
export const SITUACOES_WHATSAPP = ['desconectado', 'conectando', 'conectado'] as const;
export const situacaoWhatsappSchema = z.enum(SITUACOES_WHATSAPP);
export type SituacaoWhatsapp = z.infer<typeof situacaoWhatsappSchema>;

/** Número conectado, como a Evolution API informa: só dígitos, com o código do país (ex: `5511987654321`). */
export const numeroWhatsappConectadoSchema = z
  .string()
  .regex(/^\d{10,15}$/, 'Número de WhatsApp inválido.');

export const conexaoWhatsappSchema = z.object({
  situacao: situacaoWhatsappSchema,
  /**
   * Último número conectado; `null` se a loja nunca conectou. Depois de uma queda continua o mesmo, para o
   * alerta dizer qual número caiu; muda quando outro número é conectado.
   */
  numero: numeroWhatsappConectadoSchema.nullable(),
  /** Instante em que a conexão atual foi estabelecida; `null` fora de `conectado`. */
  conectadoEm: dataHoraSchema.nullable(),
  /**
   * Instante em que a conexão caiu sem ação do painel (o aparelho foi desconectado, a sessão foi encerrada
   * ou a instância sumiu). Preenchido = o painel alerta (RF30). Volta a `null` quando conecta de novo.
   */
  caiuEm: dataHoraSchema.nullable(),
});
export type ConexaoWhatsapp = z.infer<typeof conexaoWhatsappSchema>;

/**
 * Conteúdo do QR Code, como a Evolution API devolve (texto que o aparelho lê). O front-end gera a imagem a
 * partir dele no navegador, como no PIX (seção 12.1). Nunca vai para log nem para `localStorage`: quem o lê
 * liga o próprio WhatsApp à instância da loja.
 */
export const codigoQrWhatsappSchema = z.string().min(1).max(4096);

export const inicioConexaoWhatsappSchema = z.object({
  conexao: conexaoWhatsappSchema,
  /**
   * QR Code para o lojista ler. `null` com a loja já `conectado` ou quando a Evolution API ainda está
   * gerando o código: nesse caso ele chega pelo evento `whatsapp:atualizado`. Os QR Codes seguintes (o
   * código é trocado a cada poucos segundos) também chegam pelo evento.
   */
  codigoQr: codigoQrWhatsappSchema.nullable(),
});
export type InicioConexaoWhatsapp = z.infer<typeof inicioConexaoWhatsappSchema>;

// ---------------------------------------------------------------------------
// Rotas do painel (RF30)
// ---------------------------------------------------------------------------

export const rotaObterWhatsapp = {
  metodo: 'GET',
  caminho: '/api/painel/whatsapp',
  acesso: 'lojista',
  descricao:
    'Devolve a situação da conexão do WhatsApp da loja (RF30), lida do banco, sem chamar a Evolution API. ' +
    'Não traz QR Code. Chamada ao abrir a tela e a cada (re)conexão do canal `/painel`.',
  entrada: {},
  saida: { status: 200, corpo: conexaoWhatsappSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaIniciarConexaoWhatsapp = {
  metodo: 'POST',
  caminho: '/api/painel/whatsapp/conexao',
  acesso: 'lojista',
  descricao:
    'Gera o QR Code para o lojista conectar o número da loja (RF30). Cria a instância da loja na Evolution ' +
    'API se ainda não existir (RNF04), configura o webhook dela e pede o QR Code; a situação passa a ' +
    '`conectando`. Pode ser chamada de novo para um QR Code novo (QR vencido, página recarregada, conexão ' +
    'caída). Com a loja já `conectado`, devolve a situação sem QR Code e sem chamar a Evolution API. ' +
    'WHATSAPP_INDISPONIVEL quando a Evolution API não responde; repetir é seguro.',
  entrada: {},
  saida: { status: 200, corpo: inicioConexaoWhatsappSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'WHATSAPP_INDISPONIVEL'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Webhook da Evolution API (RF30, RNF02, RNF08)
// ---------------------------------------------------------------------------

/**
 * Token do webhook da instância: 32 bytes aleatórios em base64url (43 caracteres), gerado pelo back-end a
 * cada `rotaIniciarConexaoWhatsapp` e posto na URL do webhook enviada à Evolution API. No banco fica só o
 * SHA-256. É ele que identifica a loja e autentica a chamada (RNF08); nunca vai para log.
 */
export const tokenWebhookWhatsappSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Notificação recusada.');

export const parametrosWebhookWhatsappSchema = z.object({ tokenWebhook: tokenWebhookWhatsappSchema });
export type ParametrosWebhookWhatsapp = z.infer<typeof parametrosWebhookWhatsappSchema>;

export const rotaReceberWebhookWhatsappEvolution = {
  metodo: 'POST',
  caminho: '/api/webhooks/whatsapp/evolution/:tokenWebhook',
  acesso: 'webhook',
  descricao:
    'Notificação da Evolution API sobre a instância de uma loja (RF30). Antes de qualquer outro processamento ' +
    'procura a loja pelo SHA-256 do token do caminho (RNF08): não achou, TOKEN_WEBHOOK_INVALIDO. Achou: a ' +
    'notificação de conexão ou de QR Code vira um job na fila `conexoes-whatsapp` e a rota responde 200 na ' +
    'hora (RNF02); as demais são ignoradas. O corpo não é validado por esquema do contrato: é convertido pelo ' +
    'adaptador da Evolution API, e a situação da conexão é sempre consultada na Evolution API pelo job.',
  entrada: { parametros: parametrosWebhookWhatsappSchema },
  saida: { status: 200, corpo: confirmacaoWebhookSchema },
  erros: ['VALIDACAO', 'TOKEN_WEBHOOK_INVALIDO'],
} as const satisfies DefinicaoRota;
