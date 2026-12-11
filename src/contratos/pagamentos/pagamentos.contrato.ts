/**
 * Etapa 3 - PIX: conexão do provedor PIX pelo lojista (RF29), situação do pagamento PIX (RF10, RF26,
 * seção 5.4) e o webhook do provedor (RNF05, RNF08, RNF10).
 *
 * O provedor PIX fica atrás de uma porta do back-end (requisito novo do dono, ARQUITETURA.md, seção 12.5);
 * o Mercado Pago é o primeiro adaptador. Na etapa 3 o PIX aparece no checkout quando a loja tem o provedor
 * conectado (E3-4 (a)); o lojista conecta a própria conta e o dinheiro cai nela (E3-2 (a), seção 1.1 dos
 * requisitos). Dinheiro e Cartão na Entrega continuam sempre aceitos (E3-3 (a)).
 *
 * Etapa 6 (resposta E6-11 (a), ARQUITETURA.md, seção 11.40): o Super Admin liga ou desliga o PIX da plataforma e
 * escolhe o provedor (`configuracao-pix.contrato.ts`). Com o PIX desligado, iniciar e concluir a conexão
 * respondem PIX_DESATIVADO_PLATAFORMA; a conexão já feita fica guardada. As rotas de alteração daqui também
 * ficam fechadas com o painel somente leitura (PAINEL_SOMENTE_LEITURA, resposta E6-3 (b)).
 *
 * Pós-lançamento (pedido do dono de 10/12/2026, sem mudar requisitos): o PagBank entra como segundo provedor, com
 * adaptador próprio na mesma porta (`pagbank` em `PROVEDORES_PIX` e o webhook `rotaReceberWebhookPixPagBank`).
 * Regras e dúvidas: ARQUITETURA.md, seção 12.13 (decisoes/pos-lancamento.md, "PagBank"); fatias B79 a B81 e F80.
 *
 * Regras completas: ARQUITETURA.md, seções 11.14 a 11.20 (arquitetura/contratos-etapa-3.md) e 11.40
 * (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { dataHoraSchema } from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Provedor PIX
// ---------------------------------------------------------------------------

/**
 * Provedores PIX com adaptador no back-end. Etapa 6: o Super Admin escolhe um deles para a plataforma inteira
 * (E3-1 (a), E6-11 (a); `configuracao-pix.contrato.ts`).
 */
export const PROVEDORES_PIX = ['mercado_pago', 'pagbank'] as const;
export const provedorPixSchema = z.enum(PROVEDORES_PIX);
export type ProvedorPix = z.infer<typeof provedorPixSchema>;

/** Nome de cada provedor como aparece na tela (RF10: "confirmado automaticamente pelo Mercado Pago"). */
export const ROTULOS_PROVEDOR_PIX = {
  mercado_pago: 'Mercado Pago',
  pagbank: 'PagBank',
} as const satisfies Record<ProvedorPix, string>;

/**
 * Validade do QR Code PIX, em minutos (seção 5.4: "expira em 30 minutos"; mínimo do Mercado Pago). Vale para
 * todos os provedores.
 */
export const MINUTOS_EXPIRACAO_PIX = 30;

/**
 * Página do painel para onde o provedor devolve o lojista depois da autorização (RF29, OAuth). O back-end
 * monta a URL de retorno como `URL_FRONTEND + CAMINHO_RETORNO_CONEXAO_PIX`; a mesma URL é cadastrada na
 * aplicação do provedor. O provedor acrescenta `?code=...&state=...` (ou `?error=...` quando o lojista nega).
 */
export const CAMINHO_RETORNO_CONEXAO_PIX = '/painel/pagamentos/retorno';

// ---------------------------------------------------------------------------
// Situação da conexão (RF29)
// ---------------------------------------------------------------------------

/**
 * - `desconectado`: a loja nunca conectou ou desconectou. Só Dinheiro e Cartão na Entrega (RF29).
 * - `conectado`: o PIX aparece no checkout (RF06).
 * - `reconectar`: a conexão existe, mas o provedor recusou as credenciais (o lojista revogou a autorização
 *   na conta dele ou a renovação falhou de vez). Para o checkout vale como sem conexão (RF29: "sem conexão,
 *   a loja opera apenas com Dinheiro e Cartão na Entrega"); o lojista conecta de novo.
 */
export const SITUACOES_CONEXAO_PIX = ['desconectado', 'conectado', 'reconectar'] as const;
export const situacaoConexaoPixSchema = z.enum(SITUACOES_CONEXAO_PIX);
export type SituacaoConexaoPix = z.infer<typeof situacaoConexaoPixSchema>;

export const conexaoProvedorPixSchema = z.object({
  situacao: situacaoConexaoPixSchema,
  /** `null` em `desconectado`. */
  provedor: provedorPixSchema.nullable(),
  /** Instante da última conexão concluída; `null` em `desconectado`. */
  conectadoEm: dataHoraSchema.nullable(),
});
export type ConexaoProvedorPix = z.infer<typeof conexaoProvedorPixSchema>;

export const inicioConexaoProvedorPixSchema = z.object({
  /** Endereço da página de autorização do provedor. O front-end navega para ele (`window.location`). */
  urlAutorizacao: z.url(),
});
export type InicioConexaoProvedorPix = z.infer<typeof inicioConexaoProvedorPixSchema>;

/**
 * Estado do OAuth: 32 bytes aleatórios em base64url (43 caracteres), gerado pelo back-end em
 * `rotaIniciarConexaoProvedorPix` e devolvido pelo provedor no parâmetro `state`.
 */
export const estadoConexaoPixSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Link de retorno da conexão inválido.');

export const concluirConexaoProvedorPixEntradaSchema = z.object({
  /** Parâmetro `code` da URL de retorno, repassado sem alteração. */
  codigo: z
    .string()
    .trim()
    .min(1, 'Link de retorno da conexão inválido.')
    .max(512, 'Link de retorno da conexão inválido.'),
  /** Parâmetro `state` da URL de retorno, repassado sem alteração. */
  estado: estadoConexaoPixSchema,
});
export type ConcluirConexaoProvedorPixEntrada = z.infer<typeof concluirConexaoProvedorPixEntradaSchema>;

// ---------------------------------------------------------------------------
// Situação do pagamento PIX (seção 6 dos requisitos, RF10, RF26, seção 5.4)
// ---------------------------------------------------------------------------

/**
 * Situações do pagamento PIX. As quatro da seção 6 dos requisitos (`pendente`, `aprovado`, `expirado`,
 * `estornado`) mais três exigidas por outros requisitos (suposição registrada, seção 12.1):
 * - `cancelado`: o cliente cancelou antes de pagar (RF19).
 * - `estorno_pendente`: o estorno foi pedido e ainda não terminou (RF26: "solicita o estorno ... e mostra o
 *   resultado"; o estorno passa por fila, RNF02).
 * - `estorno_falhou`: o provedor não fez o estorno depois de todas as tentativas (RF26: mostra o resultado).
 *
 * Transições (domínio de `pagamentos`): pendente → aprovado, expirado ou cancelado; aprovado →
 * estorno_pendente; expirado ou cancelado → estorno_pendente (pagamento que chegou depois do cancelamento,
 * seção 5.4); estorno_pendente → estornado ou estorno_falhou. As demais são finais.
 */
export const SITUACOES_PAGAMENTO_PIX = [
  'pendente',
  'aprovado',
  'expirado',
  'cancelado',
  'estorno_pendente',
  'estornado',
  'estorno_falhou',
] as const;
export const situacaoPagamentoPixSchema = z.enum(SITUACOES_PAGAMENTO_PIX);
export type SituacaoPagamentoPix = z.infer<typeof situacaoPagamentoPixSchema>;

/** Texto de cada situação para o lojista. */
export const ROTULOS_SITUACAO_PAGAMENTO_PIX = {
  pendente: 'Aguardando pagamento',
  aprovado: 'PIX pago',
  expirado: 'PIX expirado',
  cancelado: 'PIX cancelado',
  estorno_pendente: 'Estorno solicitado',
  estornado: 'Estornado',
  estorno_falhou: 'Estorno não realizado',
} as const satisfies Record<SituacaoPagamentoPix, string>;

// ---------------------------------------------------------------------------
// Rotas do painel (RF29)
// ---------------------------------------------------------------------------

export const rotaObterProvedorPix = {
  metodo: 'GET',
  caminho: '/api/painel/provedor-pix',
  acesso: 'lojista',
  descricao: 'Devolve a situação da conexão da loja com o provedor PIX (RF29).',
  entrada: {},
  saida: { status: 200, corpo: conexaoProvedorPixSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaIniciarConexaoProvedorPix = {
  metodo: 'POST',
  caminho: '/api/painel/provedor-pix/conexao/inicio',
  acesso: 'lojista',
  descricao:
    'Começa a conexão OAuth com o provedor PIX (RF29). Gera um estado de uso único, ligado à loja da sessão e ' +
    'válido por 10 minutos, e devolve a URL de autorização do provedor, com retorno para ' +
    '`CAMINHO_RETORNO_CONEXAO_PIX`. Pode ser chamada com a loja já conectada (reconexão). Etapa 6: a conexão é ' +
    'com o provedor escolhido pelo Super Admin; com o PIX da plataforma desligado, PIX_DESATIVADO_PLATAFORMA ' +
    '(resposta E6-11 (a)).',
  entrada: {},
  saida: { status: 200, corpo: inicioConexaoProvedorPixSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'PIX_DESATIVADO_PLATAFORMA'],
} as const satisfies DefinicaoRota;

export const rotaConcluirConexaoProvedorPix = {
  metodo: 'POST',
  caminho: '/api/painel/provedor-pix/conexao',
  acesso: 'lojista',
  descricao:
    'Conclui a conexão OAuth (RF29) com o `code` e o `state` que o provedor pôs na URL de retorno. O estado ' +
    'precisa ser da loja da sessão, dentro da validade e não usado (ESTADO_CONEXAO_INVALIDO). O back-end troca ' +
    'o código pelas credenciais no provedor (CONEXAO_PIX_RECUSADA quando o provedor recusa o código; ' +
    'PROVEDOR_PIX_INDISPONIVEL quando não responde) e as grava criptografadas (RNF08), substituindo a conexão ' +
    'anterior. A partir daí o PIX aparece no checkout (RF06). Etapa 6: com o PIX da plataforma desligado depois ' +
    'do início, PIX_DESATIVADO_PLATAFORMA, sem trocar o código nem gravar nada (resposta E6-11 (a)).',
  entrada: { corpo: concluirConexaoProvedorPixEntradaSchema },
  saida: { status: 200, corpo: conexaoProvedorPixSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'PIX_DESATIVADO_PLATAFORMA',
    'ESTADO_CONEXAO_INVALIDO',
    'CONEXAO_PIX_RECUSADA',
    'PROVEDOR_PIX_INDISPONIVEL',
  ],
} as const satisfies DefinicaoRota;

/** Resposta do dono à dúvida E3-6: (b) (ARQUITETURA.md, seções 11.15 e 12.7). */
export const rotaDesconectarProvedorPix = {
  metodo: 'DELETE',
  caminho: '/api/painel/provedor-pix/conexao',
  acesso: 'lojista',
  descricao:
    'Desconecta a loja do provedor PIX (RF29: "pode desconectar"). Recusada com PEDIDOS_PIX_AGUARDANDO_PAGAMENTO ' +
    'enquanto a loja tiver pedido em `aguardando_pagamento` (espera de no máximo 30 minutos, seção 5.4). Sem esses ' +
    'pedidos, apaga as credenciais na hora: o PIX sai do checkout e a situação passa a `desconectado`. Estornos ' +
    'pedidos depois disso ficam `estorno_falhou` (o lojista devolve pela conta dele no provedor). Loja já ' +
    'desconectada também responde 204.',
  entrada: {},
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Webhook do provedor (RNF05, RNF08, RNF10)
// ---------------------------------------------------------------------------

export const confirmacaoWebhookSchema = z.object({ recebido: z.literal(true) });
export type ConfirmacaoWebhook = z.infer<typeof confirmacaoWebhookSchema>;

export const rotaReceberWebhookPixMercadoPago = {
  metodo: 'POST',
  caminho: '/api/webhooks/pix/mercado-pago',
  acesso: 'webhook',
  descricao:
    'Notificação de pagamento do Mercado Pago (RNF05). Antes de qualquer processamento confere a assinatura ' +
    '(cabeçalhos `x-signature` e `x-request-id` com o `data.id` da query string, RNF08): inválida ou ausente, ' +
    'ASSINATURA_WEBHOOK_INVALIDA. Válida: notificação que não é de pagamento é ignorada; a de pagamento vira um ' +
    'job na fila `webhooks-pix` e a rota responde 200 na hora (RNF02). O corpo não é confiável nem validado por ' +
    'esquema do contrato: o job consulta a situação no provedor. Repetir a notificação não muda o pedido duas ' +
    'vezes (RNF10). Falha ao enfileirar responde ERRO_INTERNO, para o provedor tentar de novo.',
  entrada: {},
  saida: { status: 200, corpo: confirmacaoWebhookSchema },
  erros: ['ASSINATURA_WEBHOOK_INVALIDA'],
} as const satisfies DefinicaoRota;

/**
 * Pós-lançamento (10/12/2026): webhook do PagBank, segundo provedor (fatias B79 e B80). Decisão do dono R5-6
 * (11/12/2026; ARQUITETURA.md, seção 12.13): sem assinatura nem chave pública; a notificação é só um aviso e o
 * pagamento é confirmado pela reconsulta à API do PagBank com as credenciais da loja dona do pagamento.
 */
export const rotaReceberWebhookPixPagBank = {
  metodo: 'POST',
  caminho: '/api/webhooks/pix/pagbank',
  acesso: 'webhook',
  descricao:
    'Notificação de pedido do PagBank (RNF05), enviada para a URL que a cobrança informou em `notification_urls`. ' +
    'Sem conferência de assinatura (decisão R5-6): o corpo não é confiável e só o identificador do pedido no PagBank ' +
    'é lido dele. Sem identificador de pedido: ignorada. Com identificador que não é de um pagamento PIX do PagBank ' +
    'já registrado: ignorada, sem job e sem dizer nada a quem chamou. Com o de um pagamento registrado: vira um job ' +
    'na fila `webhooks-pix`, que consulta o pedido na API do PagBank com as credenciais da loja desse pagamento e só ' +
    'confirma com a situação devolvida pela API (RNF08). Responde 200 `{ recebido: true }` nos três casos, na hora ' +
    '(RNF02). Repetir a notificação não muda o pedido duas vezes (RNF10). Falha ao enfileirar responde ERRO_INTERNO, ' +
    'para o provedor tentar de novo.',
  entrada: {},
  saida: { status: 200, corpo: confirmacaoWebhookSchema },
  erros: [],
} as const satisfies DefinicaoRota;
