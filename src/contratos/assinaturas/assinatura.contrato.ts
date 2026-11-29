/**
 * Etapa 6 - Assinatura da loja (RF15, RF32, RF33; RNF05 (b): "assinatura do SaaS, na conta do dono da plataforma",
 * confirmada por webhook; entidade Assinatura da seção 6: plano, situação, fim do teste, próxima cobrança,
 * identificador no Mercado Pago).
 *
 * Situação da loja (entidade Tenant da seção 6): `teste`, `ativa`, `inadimplente` ou `bloqueada`, pelas respostas
 * E6-1 (a), E6-4 (a) e E6-7 (a) (ARQUITETURA.md, seções 11.37 e 12.10): `teste` até o fim do teste grátis;
 * `ativa` com a mensalidade paga; `inadimplente` nos 3 dias de tolerância depois da data da cobrança sem pagamento
 * aprovado (a loja opera normalmente, com o aviso); `bloqueada` depois da tolerância ou pelo Super Admin. O
 * instante exato em que a loja passa a sem pagamento: E6-12 (b), 00:00 de São Paulo do dia seguinte (seção 12.10).
 *
 * Segunda versão (respostas de 29/11): `assinaturaLojaSchema` ganha `vencimentoEm`, `bloqueioEm` e
 * `bloqueadaPeloSuperAdmin` (aviso do RF33 no painel); `rotaIniciarAssinatura` ganha a regra das respostas E6-4 (a)
 * e E6-6 (a) e o erro ASSINATURA_JA_AUTORIZADA.
 *
 * Regras completas: ARQUITETURA.md, seções 11.35 a 11.37 (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { centavosSchema, dataHoraSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { confirmacaoWebhookSchema } from '../pagamentos/pagamentos.contrato';

// ---------------------------------------------------------------------------
// Prazos (RF32, RF33)
// ---------------------------------------------------------------------------

/** Teste grátis de toda loja nova, contado da criação da loja (RF32: "7 dias de teste grátis"). */
export const DIAS_TESTE_GRATIS = 7;

/** Tolerância antes do bloqueio por falta de pagamento (RF33, premissa: "prazo de 3 dias"). */
export const DIAS_TOLERANCIA_INADIMPLENCIA = 3;

/**
 * Página do painel para onde o Mercado Pago devolve o lojista depois de autorizar a assinatura. O back-end monta
 * `URL_FRONTEND + CAMINHO_RETORNO_ASSINATURA`. A volta não confirma nada: quem confirma é o webhook (RNF05).
 */
export const CAMINHO_RETORNO_ASSINATURA = '/painel/assinatura';

// ---------------------------------------------------------------------------
// Situação da loja (seção 6, entidade Tenant)
// ---------------------------------------------------------------------------

/** As quatro situações da loja na seção 6 dos requisitos. */
export const SITUACOES_LOJA = ['teste', 'ativa', 'inadimplente', 'bloqueada'] as const;
export const situacaoLojaSchema = z.enum(SITUACOES_LOJA);
export type SituacaoLoja = z.infer<typeof situacaoLojaSchema>;

export const ROTULOS_SITUACAO_LOJA = {
  teste: 'Em teste',
  ativa: 'Ativa',
  inadimplente: 'Inadimplente',
  bloqueada: 'Bloqueada',
} as const satisfies Record<SituacaoLoja, string>;

// ---------------------------------------------------------------------------
// Situação da assinatura no Mercado Pago (seção 6, entidade Assinatura)
// ---------------------------------------------------------------------------

/**
 * Situação da autorização de cobrança recorrente no Mercado Pago. Não diz se a mensalidade está paga: isso é a
 * situação da loja. Substitui a suposição provisória da dúvida 4 da seção 12.2 (seção 12.10):
 * - `sem_assinatura`: o lojista ainda não assinou nenhum plano (teste grátis).
 * - `aguardando_autorizacao`: a assinatura foi criada no Mercado Pago e o lojista ainda não concluiu a autorização
 *   na página dele.
 * - `autorizada`: o Mercado Pago cobra a mensalidade todo mês sem ação manual (RF32).
 * - `pausada`: o Mercado Pago suspendeu as cobranças; nenhuma mensalidade é cobrada enquanto durar.
 * - `cancelada`: cancelada no Mercado Pago; nenhuma mensalidade é cobrada.
 */
export const SITUACOES_ASSINATURA = [
  'sem_assinatura',
  'aguardando_autorizacao',
  'autorizada',
  'pausada',
  'cancelada',
] as const;
export const situacaoAssinaturaSchema = z.enum(SITUACOES_ASSINATURA);
export type SituacaoAssinatura = z.infer<typeof situacaoAssinaturaSchema>;

export const ROTULOS_SITUACAO_ASSINATURA = {
  sem_assinatura: 'Sem assinatura',
  aguardando_autorizacao: 'Aguardando autorização no Mercado Pago',
  autorizada: 'Cobrança mensal automática',
  pausada: 'Cobrança pausada no Mercado Pago',
  cancelada: 'Cancelada no Mercado Pago',
} as const satisfies Record<SituacaoAssinatura, string>;

// ---------------------------------------------------------------------------
// Assinatura vista pelo lojista (RF15, RF32)
// ---------------------------------------------------------------------------

/** Plano que o lojista pode assinar (só planos ativos). */
export const planoDisponivelSchema = z.object({
  id: idSchema,
  nome: z.string(),
  valorMensal: centavosSchema,
});
export type PlanoDisponivel = z.infer<typeof planoDisponivelSchema>;

export const listaPlanosDisponiveisSchema = z.object({
  /** Planos ativos, na ordem de cadastro. */
  planos: z.array(planoDisponivelSchema),
});
export type ListaPlanosDisponiveis = z.infer<typeof listaPlanosDisponiveisSchema>;

/** Plano da assinatura, com o valor que é cobrado desta loja. */
export const planoAssinaturaSchema = z.object({
  id: idSchema,
  /** Nome atual do plano. */
  nome: z.string(),
  /**
   * Mensalidade cobrada desta loja, gravada na assinatura ao assinar (seção 4.14). Editar o valor do plano ou
   * desativá-lo depois não muda este valor (resposta E6-5 (a)).
   */
  valorMensal: centavosSchema,
});
export type PlanoAssinatura = z.infer<typeof planoAssinaturaSchema>;

export const assinaturaLojaSchema = z.object({
  /** Situação da loja (seção 6). */
  situacaoLoja: situacaoLojaSchema,
  /** Situação da cobrança recorrente no Mercado Pago. */
  situacao: situacaoAssinaturaSchema,
  /** Fim do teste grátis: criação da loja + `DIAS_TESTE_GRATIS` dias (RF32). */
  fimTeste: dataHoraSchema,
  /** `null` com `sem_assinatura`. */
  plano: planoAssinaturaSchema.nullable(),
  /** Data da próxima mensalidade (seção 6: "próxima cobrança"); `null` quando não há cobrança prevista. */
  proximaCobrancaEm: dataHoraSchema.nullable(),
  /**
   * Segunda versão (RF33, respostas E6-4 (a) e E6-7 (a)). Data da cobrança que a loja tem de pagar a seguir: o fim
   * do teste até o primeiro pagamento aprovado; depois de cada pagamento aprovado, a próxima cobrança lida no
   * Mercado Pago (seção 11.36). Só avança com pagamento aprovado. Igual a `fimTeste` quando a loja nunca pagou.
   */
  vencimentoEm: dataHoraSchema,
  /**
   * Segunda versão (RF33: "Após 3 dias de tolerância"; E6-7 (a)): `vencimentoEm` + `DIAS_TOLERANCIA_INADIMPLENCIA`
   * dias. Sem pagamento aprovado até este instante, a loja fica `bloqueada`. É a data que o aviso mostra.
   */
  bloqueioEm: dataHoraSchema,
  /**
   * Segunda versão (RF14, respostas E6-1 (a) e E6-2 (a)). Bloqueio pelo Super Admin, guardado à parte da falta de
   * pagamento: com `true`, `situacaoLoja` é `bloqueada` qualquer que seja o pagamento, e pagar não desbloqueia.
   * Decide o texto do aviso no painel.
   */
  bloqueadaPeloSuperAdmin: z.boolean(),
});
export type AssinaturaLoja = z.infer<typeof assinaturaLojaSchema>;

export const iniciarAssinaturaEntradaSchema = z.object({ planoId: idSchema });
export type IniciarAssinaturaEntrada = z.infer<typeof iniciarAssinaturaEntradaSchema>;

export const inicioAssinaturaSchema = z.object({
  /** Página do Mercado Pago em que o lojista autoriza a cobrança mensal. O front-end navega para ela. */
  urlPagamento: z.url(),
});
export type InicioAssinatura = z.infer<typeof inicioAssinaturaSchema>;

// ---------------------------------------------------------------------------
// Rotas do painel (RF15, RF32)
// ---------------------------------------------------------------------------

export const rotaObterAssinatura = {
  metodo: 'GET',
  caminho: '/api/painel/assinatura',
  acesso: 'lojista',
  descricao:
    'Devolve a situação da loja e da assinatura dela (RF15, RF32): fim do teste grátis, plano, valor e próxima ' +
    'cobrança; a partir da segunda versão, também a data da cobrança a pagar, a do bloqueio e o bloqueio pelo ' +
    'Super Admin (RF33, RF14). Loja anterior à etapa 6 sem assinatura gravada recebe a assinatura em teste com o ' +
    'fim do teste contado da criação da loja (seção 4.14). Responde também com o painel somente leitura.',
  entrada: {},
  saida: { status: 200, corpo: assinaturaLojaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaListarPlanosAssinatura = {
  metodo: 'GET',
  caminho: '/api/painel/assinatura/planos',
  acesso: 'lojista',
  descricao: 'Lista os planos ativos que o lojista pode assinar (RF32), na ordem de cadastro.',
  entrada: {},
  saida: { status: 200, corpo: listaPlanosDisponiveisSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

/** Respostas do dono às dúvidas E6-4 (a), E6-5 (a) e E6-6 (a) (ARQUITETURA.md, seções 11.36 e 12.10). */
export const rotaIniciarAssinatura = {
  metodo: 'POST',
  caminho: '/api/painel/assinatura',
  acesso: 'lojista',
  descricao:
    'Assina um plano ativo (RF32): cria a assinatura com cobrança mensal automática no Mercado Pago, na conta do ' +
    'SaaS (RNF05 (b)), e devolve a página do Mercado Pago em que o lojista autoriza a cobrança. A assinatura só ' +
    'vale depois da confirmação por webhook. Pode ser chamada a qualquer momento, inclusive no teste grátis e com ' +
    'o painel somente leitura (E6-4 (a)): antes do fim do teste, a primeira cobrança é no fim do teste; depois, na ' +
    'hora; as seguintes, a cada mês da primeira. Com assinatura `autorizada`: ASSINATURA_JA_AUTORIZADA (sem troca ' +
    'de plano, E6-6 (a)); com `aguardando_autorizacao` ou `pausada`, a anterior é cancelada no Mercado Pago e ' +
    'substituída. Plano inexistente ou inativo: PLANO_NAO_ENCONTRADO. Mercado Pago fora do ar: ' +
    'COBRANCA_ASSINATURA_INDISPONIVEL, sem mudar nada (repetir é seguro).',
  entrada: { corpo: iniciarAssinaturaEntradaSchema },
  saida: { status: 200, corpo: inicioAssinaturaSchema },
  erros: [
    ...ERROS_ROTA_AUTENTICADA,
    'VALIDACAO',
    'PLANO_NAO_ENCONTRADO',
    'ASSINATURA_JA_AUTORIZADA',
    'COBRANCA_ASSINATURA_INDISPONIVEL',
  ],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Webhook do Mercado Pago, conta do SaaS (RNF05 (b), RNF08, RNF10)
// ---------------------------------------------------------------------------

export const rotaReceberWebhookAssinaturaMercadoPago = {
  metodo: 'POST',
  caminho: '/api/webhooks/assinaturas/mercado-pago',
  acesso: 'webhook',
  descricao:
    'Notificação de assinatura e de cobrança mensal do Mercado Pago, na conta do SaaS (RNF05 (b)). Antes de ' +
    'qualquer processamento confere a assinatura digital da notificação com o segredo da aplicação do SaaS ' +
    '(RNF08): inválida ou ausente, ASSINATURA_WEBHOOK_INVALIDA. Válida: notificação de outro tipo é ignorada; a de ' +
    'assinatura ou de cobrança vira um job na fila `webhooks-assinatura` e a rota responde 200 na hora (RNF02). O ' +
    'corpo não é confiável: o job consulta o Mercado Pago. Repetir a notificação não muda nada duas vezes (RNF10). ' +
    'Falha ao enfileirar responde ERRO_INTERNO, para o Mercado Pago tentar de novo.',
  entrada: {},
  saida: { status: 200, corpo: confirmacaoWebhookSchema },
  erros: ['ASSINATURA_WEBHOOK_INVALIDA'],
} as const satisfies DefinicaoRota;
