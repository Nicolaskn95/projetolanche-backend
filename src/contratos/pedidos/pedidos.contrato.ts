/**
 * Etapa 2 - Pedido: status (seção 5.1), itens, total (seção 5.2), troco (seção 5.3) e as duas visões
 * do pedido: a do cliente final (página de acompanhamento, RF17) e a do lojista (Kanban, RF09).
 *
 * As rotas estão em `pedidos-publico.contrato.ts` e `pedidos-painel.contrato.ts`; os eventos de tempo
 * real, em `tempo-real/tempo-real.contrato.ts`.
 *
 * Regras que valem para todo o pedido:
 * - Preços, taxa, desconto e total são sempre calculados no servidor a partir do cardápio e das zonas
 *   de entrega (RNF08). O preço "esperado" que o navegador envia serve só para avisar o que mudou (seção 5.6).
 * - O pedido guarda cópias (nome, preço, opções, endereço), nunca referências vivas (seção 5.2).
 * - Pedido de outra loja é tratado como inexistente: PEDIDO_NAO_ENCONTRADO (RNF08, RNF14).
 */
import { z } from 'zod';

import {
  cepSchema,
  centavosSchema,
  dataHoraSchema,
  idSchema,
  numeroEnderecoEntradaSchema,
  prazoAceiteMinutosSchema,
  telefoneSchema,
  ufSchema,
} from '../comum/primitivos';
import { provedorPixSchema, situacaoPagamentoPixSchema } from '../pagamentos/pagamentos.contrato';

// ---------------------------------------------------------------------------
// Status do pedido (seção 5.1): exatamente os nove, nesta ordem
// ---------------------------------------------------------------------------

export const STATUS_PEDIDO = [
  'aguardando_pagamento',
  'novo',
  'confirmado',
  'em_preparo',
  'saiu_para_entrega',
  'pronto_para_retirada',
  'concluido',
  'recusado',
  'cancelado',
] as const;
export const statusPedidoSchema = z.enum(STATUS_PEDIDO);
export type StatusPedido = z.infer<typeof statusPedidoSchema>;

/** Nome de cada status como aparece para o cliente e para o lojista (seção 5.1). */
export const ROTULOS_STATUS_PEDIDO = {
  aguardando_pagamento: 'Aguardando Pagamento',
  novo: 'Novo',
  confirmado: 'Confirmado',
  em_preparo: 'Em Preparo',
  saiu_para_entrega: 'Saiu para Entrega',
  pronto_para_retirada: 'Pronto para Retirada',
  concluido: 'Concluído',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
} as const satisfies Record<StatusPedido, string>;

/**
 * Transições permitidas (seção 5.1), sem considerar quem age nem o tipo do pedido.
 * Restrições que se somam a esta tabela (aplicadas pelo domínio do back-end):
 * - `saiu_para_entrega` só no Delivery; `pronto_para_retirada` só na Retirada (seção 5.1).
 * - Cliente (RF19): só cancela, e só em `aguardando_pagamento` ou `novo`.
 * - Lojista (RF09, RF26): avança, recusa só em `novo` e cancela de `confirmado` em diante. No `novo` ele
 *   só recusa (resposta da dúvida E2-4, ARQUITETURA.md, seção 12.4).
 * - `aguardando_pagamento` só existe com PIX: o pedido PIX nasce nele (etapa 3); os demais nascem `novo`.
 *   Só o sistema o tira dali: o pagamento confirmado leva a `novo` e a expiração do PIX, a `cancelado`
 *   (seção 5.4); o cliente também pode cancelar (RF19).
 */
export const TRANSICOES_STATUS_PEDIDO = {
  aguardando_pagamento: ['novo', 'cancelado'],
  novo: ['confirmado', 'recusado', 'cancelado'],
  confirmado: ['em_preparo', 'cancelado'],
  em_preparo: ['saiu_para_entrega', 'pronto_para_retirada', 'cancelado'],
  saiu_para_entrega: ['concluido', 'cancelado'],
  pronto_para_retirada: ['concluido', 'cancelado'],
  concluido: [],
  recusado: [],
  cancelado: [],
} as const satisfies Record<StatusPedido, readonly StatusPedido[]>;

/**
 * Colunas do Kanban (seção 5.1), na ordem da tela. `aguardando_pagamento`, `recusado` e `cancelado`
 * não têm coluna e não aparecem no Kanban.
 */
export const COLUNAS_KANBAN = [
  { id: 'novo', titulo: 'Novo', status: ['novo'] },
  { id: 'confirmado', titulo: 'Confirmado', status: ['confirmado'] },
  { id: 'em_preparo', titulo: 'Em Preparo', status: ['em_preparo'] },
  { id: 'saiu_ou_pronto', titulo: 'Saiu / Pronto', status: ['saiu_para_entrega', 'pronto_para_retirada'] },
  { id: 'concluido', titulo: 'Concluído', status: ['concluido'] },
] as const satisfies readonly {
  readonly id: string;
  readonly titulo: string;
  readonly status: readonly StatusPedido[];
}[];

// ---------------------------------------------------------------------------
// Tipo de entrega e forma de pagamento
// ---------------------------------------------------------------------------

/** RF05. */
export const TIPOS_ENTREGA = ['delivery', 'retirada'] as const;
export const tipoEntregaSchema = z.enum(TIPOS_ENTREGA);
export type TipoEntrega = z.infer<typeof tipoEntregaSchema>;

/**
 * Formas de pagamento (RF06). `pix` (PIX Online) entra na etapa 3 e só é aceito com a loja conectada ao
 * provedor PIX (`lojaPublicaSchema.pixDisponivel`, RF29). Dinheiro e Cartão na Entrega são sempre aceitos (E3-3).
 */
export const FORMAS_PAGAMENTO = ['dinheiro', 'cartao_entrega', 'pix'] as const;
export const formaPagamentoSchema = z.enum(FORMAS_PAGAMENTO);
export type FormaPagamento = z.infer<typeof formaPagamentoSchema>;

// ---------------------------------------------------------------------------
// Origem do cancelamento (seção 5.1) e cancelamento automático (RF37), rc.3
// ---------------------------------------------------------------------------

/** Seção 5.1: todo pedido Cancelado guarda a origem: PIX expirado, cliente, lojista ou falta de resposta. */
export const ORIGENS_CANCELAMENTO = ['pix_expirado', 'cliente', 'lojista', 'falta_resposta'] as const;
export const origemCancelamentoSchema = z.enum(ORIGENS_CANCELAMENTO);
export type OrigemCancelamento = z.infer<typeof origemCancelamentoSchema>;

/** RF37: motivo enviado ao cliente no cancelamento por falta de resposta da loja. */
export const MOTIVO_CANCELAMENTO_FALTA_RESPOSTA = 'A loja não confirmou seu pedido a tempo.';

// ---------------------------------------------------------------------------
// Limites de tamanho da entrada (suposições registradas na seção 12.1)
// ---------------------------------------------------------------------------

export const MAXIMO_ITENS_POR_PEDIDO = 50;
export const QUANTIDADE_MAXIMA_POR_ITEM = 99;
export const TAMANHO_MAXIMO_OBSERVACAO = 140;
export const TAMANHO_MAXIMO_MOTIVO = 200;

// ---------------------------------------------------------------------------
// Token de acompanhamento (RF17)
// ---------------------------------------------------------------------------

/**
 * Token da página de acompanhamento: 32 bytes aleatórios em base64url, sem preenchimento
 * (43 caracteres). RF17: o link é único e não adivinhável; o token é a única credencial da página.
 */
export const tokenAcompanhamentoSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Link de acompanhamento inválido.');
export type TokenAcompanhamento = z.infer<typeof tokenAcompanhamentoSchema>;

// ---------------------------------------------------------------------------
// Endereço de entrega (RF16): entrada do checkout e cópia guardada no pedido
// ---------------------------------------------------------------------------

/**
 * Endereço do Delivery (RF16). Rua, bairro e cidade vêm do ViaCEP quando ele ajuda; o cliente completa
 * número, complemento e ponto de referência. `uf` é `null` quando o bairro foi escolhido na lista.
 * A zona (e a taxa) é encontrada no servidor por cidade e bairro, com a normalização do RF11.
 */
export const enderecoEntregaSchema = z.object({
  cep: cepSchema,
  logradouro: z
    .string()
    .trim()
    .min(1, 'Informe a rua.')
    .max(120, 'A rua deve ter no máximo 120 caracteres.'),
  numero: z
    .string()
    .trim()
    .min(1, 'Informe o número.')
    .max(10, 'O número deve ter no máximo 10 caracteres.'),
  complemento: z
    .string()
    .trim()
    .min(1, 'Deixe o complemento sem valor quando não houver.')
    .max(60, 'O complemento deve ter no máximo 60 caracteres.')
    .nullable(),
  pontoReferencia: z
    .string()
    .trim()
    .min(1, 'Deixe o ponto de referência sem valor quando não houver.')
    .max(120, 'O ponto de referência deve ter no máximo 120 caracteres.')
    .nullable(),
  bairro: z
    .string()
    .trim()
    .min(1, 'Informe o bairro.')
    .max(80, 'O bairro deve ter no máximo 80 caracteres.'),
  cidade: z
    .string()
    .trim()
    .min(1, 'Informe a cidade.')
    .max(80, 'A cidade deve ter no máximo 80 caracteres.'),
  uf: ufSchema.nullable(),
});
export type EnderecoEntrega = z.infer<typeof enderecoEntregaSchema>;

/**
 * rc.3, item 10 (resposta R3-4 (b)): endereço do Delivery **na entrada** do checkout. O número é só dígitos ou
 * `SEM_NUMERO`; a cópia guardada no pedido (`enderecoEntregaSchema`) continua aceitando o texto livre dos
 * pedidos anteriores à rc.3.
 */
export const enderecoEntregaEntradaSchema = enderecoEntregaSchema.extend({
  numero: numeroEnderecoEntradaSchema,
});
export type EnderecoEntregaEntrada = z.infer<typeof enderecoEntregaEntradaSchema>;

// ---------------------------------------------------------------------------
// Partes do pedido devolvidas pela API
// ---------------------------------------------------------------------------

/** Cópia de uma opção escolhida, feita na criação do pedido. */
export const opcaoItemPedidoSchema = z.object({
  grupoId: idSchema,
  nomeGrupo: z.string(),
  opcaoId: idSchema,
  nome: z.string(),
  precoAdicional: centavosSchema,
});
export type OpcaoItemPedido = z.infer<typeof opcaoItemPedidoSchema>;

/** Cópia de um item, feita na criação do pedido (seção 5.2). */
export const itemPedidoSchema = z.object({
  /** Só para rastreio: o produto pode ter sido alterado ou excluído depois. */
  produtoId: idSchema,
  nome: z.string(),
  /** Preço base do produto no momento da compra, em centavos. */
  precoUnitario: centavosSchema,
  quantidade: z.number().int().min(1).max(QUANTIDADE_MAXIMA_POR_ITEM),
  /**
   * Ex: "tirar picles" (RF03). Etapa 7: `null` também depois da exclusão dos dados do cliente (RNF09,
   * seção 11.45).
   */
  observacao: z.string().nullable(),
  /** Na ordem dos grupos do produto e, dentro do grupo, na ordem das opções. */
  opcoes: z.array(opcaoItemPedidoSchema),
  /** (precoUnitario + soma dos adicionais) × quantidade. */
  total: centavosSchema,
});
export type ItemPedido = z.infer<typeof itemPedidoSchema>;

/** Pagamento do pedido, como o lojista vê (RF09: forma de pagamento e troco; seção 5.3). */
export const pagamentoPedidoSchema = z.object({
  forma: formaPagamentoSchema,
  /** Só no `dinheiro`: "troco para"; `null` quando o cliente não precisa de troco. */
  trocoPara: centavosSchema.nullable(),
  /** Troco a levar: `trocoPara - total` (seção 5.3). `null` quando `trocoPara` é `null`. */
  troco: centavosSchema.nullable(),
  /**
   * Etapa 3. Só com a forma `pix`; `null` nas demais. RF10: `aprovado` diz que o PIX foi confirmado
   * automaticamente pelo provedor. RF26: depois de recusar ou cancelar um pedido pago, `estorno_pendente`,
   * `estornado` ou `estorno_falhou` é o resultado do estorno.
   */
  pix: z
    .object({
      provedor: provedorPixSchema,
      situacao: situacaoPagamentoPixSchema,
    })
    .nullable(),
});
export type PagamentoPedido = z.infer<typeof pagamentoPedidoSchema>;

// ---------------------------------------------------------------------------
// Visão do cliente final (RF17: status atual, itens, total e previsão)
// ---------------------------------------------------------------------------

export const pedidoPublicoSchema = z.object({
  /** Sequencial por loja, a partir de 1 (seção 6). Exibido como "#12". */
  numero: z.number().int().min(1),
  status: statusPedidoSchema,
  tipo: tipoEntregaSchema,
  /** Identifica a página de acompanhamento: `/<slug>/pedidos/<tokenAcompanhamento>`. */
  tokenAcompanhamento: tokenAcompanhamentoSchema,
  itens: z.array(itemPedidoSchema).min(1),
  /** subtotal - desconto + taxa de entrega (seção 5.2). */
  total: centavosSchema,
  /** Motivo da recusa ou do cancelamento (RF26: "enviado ao cliente"); `null` nos demais status. */
  motivoCancelamento: z.string().nullable(),
  /**
   * Previsão (RF17), gravada quando o lojista confirma: instante da confirmação + tempo estimado da loja
   * para o tipo do pedido naquele instante (resposta da dúvida E2-2). `null` antes da confirmação e quando a
   * loja não informou o tempo estimado.
   */
  previsaoEm: dataHoraSchema.nullable(),
  /** `true` em `aguardando_pagamento` e `novo` (RF19); o botão de cancelar só aparece com `true`. */
  podeCancelar: z.boolean(),
  /**
   * Etapa 3 (RF06: "QR Code e Copia e Cola no próprio app"). Presente só com o pedido em
   * `aguardando_pagamento` e o pagamento `pendente`; `null` em qualquer outro caso, inclusive depois de pago.
   * O front-end gera a imagem do QR Code a partir de `copiaECola` (seção 3.9 do front-end).
   */
  pix: z
    .object({
      /** Código PIX Copia e Cola (BR Code), como o provedor devolveu. */
      copiaECola: z.string().min(1),
      /** Fim da validade (seção 5.4: 30 minutos). Depois dele o servidor cancela o pedido sem pagamento. */
      expiraEm: dataHoraSchema,
    })
    .nullable(),
});
export type PedidoPublico = z.infer<typeof pedidoPublicoSchema>;

// ---------------------------------------------------------------------------
// Visão do lojista (RF09: cliente, itens com observações, endereço, forma de pagamento e troco)
// ---------------------------------------------------------------------------

/**
 * O que o lojista pode fazer com o pedido agora, calculado no servidor pela máquina de estados
 * (RF09: só as transições da seção 5.1). A tela mostra os botões a partir daqui e não recalcula.
 */
export const acoesPedidoPainelSchema = z.object({
  /** Próximo status do avanço (`rotaAvancarStatusPedido`); `null` quando não há avanço. */
  proximoStatus: statusPedidoSchema.nullable(),
  /** `true` só em `novo` (`rotaRecusarPedido`). */
  podeRecusar: z.boolean(),
  /**
   * `true` de `confirmado` até `saiu_para_entrega` ou `pronto_para_retirada` (`rotaCancelarPedidoLoja`).
   * `false` em `novo`: ali o lojista só recusa (dúvida E2-4).
   */
  podeCancelar: z.boolean(),
});
export type AcoesPedidoPainel = z.infer<typeof acoesPedidoPainelSchema>;

export const pedidoPainelSchema = z.object({
  id: idSchema,
  numero: z.number().int().min(1),
  status: statusPedidoSchema,
  tipo: tipoEntregaSchema,
  /** Ordena os cartões dentro da coluna. */
  criadoEm: dataHoraSchema,
  /**
   * Cópia do nome e do WhatsApp do checkout. Etapa 7: `null` depois da exclusão dos dados do cliente
   * (RNF09, E7-2 (a), seção 11.45); a tela mostra "Dados do cliente excluídos".
   */
  cliente: z
    .object({
      nome: z.string(),
      whatsapp: telefoneSchema,
    })
    .nullable(),
  itens: z.array(itemPedidoSchema).min(1),
  /**
   * Cópia do endereço no Delivery; `null` na Retirada. Etapa 7: `null` também depois da exclusão dos dados do
   * cliente (RNF09, seção 11.45).
   */
  endereco: enderecoEntregaSchema.nullable(),
  /** subtotal - desconto + taxa de entrega (seção 5.2); base do troco. */
  total: centavosSchema,
  pagamento: pagamentoPedidoSchema,
  acoes: acoesPedidoPainelSchema,
  /**
   * Etapa 4 (RF28). Entregador atribuído quando o lojista marcou "Saiu para Entrega"; `null` sem entregador
   * (despacho sem motoboy, Retirada ou pedido ainda não despachado). Cópia do nome gravada no despacho: mudanças
   * posteriores no cadastro do entregador não alteram o pedido (seção 5.2).
   */
  entregador: z
    .object({
      id: idSchema,
      nome: z.string(),
    })
    .nullable(),
  /** rc.3 (seção 5.1). `null` fora de `cancelado` e nos pedidos cancelados antes da rc.3 (sem migração). */
  origemCancelamento: origemCancelamentoSchema.nullable(),
  /** rc.3: instante da passagem a `cancelado`. `null` fora de `cancelado` e nos cancelados antes da rc.3. */
  canceladoEm: dataHoraSchema.nullable(),
  /**
   * rc.3 (RF37, seção 5.7): prazo gravado quando o pedido entrou em `novo`. `inicioEm` = entrada em `novo` (no
   * PIX, a confirmação do pagamento); `limiteEm` = `inicioEm` + `minutos`. `null` se o pedido nunca entrou em
   * `novo` ou entrou antes da rc.3.
   */
  prazoAceite: z
    .object({
      minutos: prazoAceiteMinutosSchema,
      inicioEm: dataHoraSchema,
      limiteEm: dataHoraSchema,
    })
    .nullable(),
});
export type PedidoPainel = z.infer<typeof pedidoPainelSchema>;
