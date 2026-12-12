/**
 * Etapa 2 - Pedido pelo cliente final: checkout (RF03 a RF06, RF16, RF20, RF25, seção 5.6, RNF10),
 * página de acompanhamento (RF17) e cancelamento pelo cliente (RF19).
 * Etapa 5 - Cupom de desconto no checkout (RF18, seções 5.2, 5.5 e 5.6; ARQUITETURA.md, seção 11.29).
 * Pós-lançamento (11/12/2026) - CPF do pagador no PIX quando o provedor o exige (RF04, decisão R5-5; ARQUITETURA.md,
 * seção 12.13; fatias B80 e F81).
 * Taxa por raio (12/12/2026) - Ponto de entrega e taxa esperada no Delivery (RF05, RF16, RF20, seções 5.6 e 5.8;
 * ARQUITETURA.md, seção 12.13; fatias B84 e F82, F85).
 *
 * Rotas públicas, com a loja identificada pelo slug (RNF03, RNF08). Na página de acompanhamento, o
 * pedido é procurado pelo token **dentro** da loja do slug: token de outra loja é PEDIDO_NAO_ENCONTRADO.
 */
import { z } from 'zod';

import { MAXIMO_GRUPOS_POR_PRODUTO, MAXIMO_OPCOES_POR_GRUPO } from '../cardapio/cardapio.contrato';
import { parametrosLojaPublicaSchema } from '../cardapio/cardapio-publico.contrato';
import { centavosSchema, coordenadasSchema, cpfSchema, idSchema, telefoneSchema } from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';
import { codigoCupomSchema } from '../cupons/cupons.contrato';
import {
  enderecoEntregaEntradaSchema,
  MAXIMO_ITENS_POR_PEDIDO,
  pedidoPublicoSchema,
  QUANTIDADE_MAXIMA_POR_ITEM,
  TAMANHO_MAXIMO_OBSERVACAO,
  tokenAcompanhamentoSchema,
} from './pedidos.contrato';

// ---------------------------------------------------------------------------
// Entrada do checkout
// ---------------------------------------------------------------------------

/** Uma opção escolhida no item: o grupo e a opção, pelos identificadores do cardápio público. */
export const opcaoEscolhidaEntradaSchema = z.object({
  grupoId: idSchema,
  opcaoId: idSchema,
});
export type OpcaoEscolhidaEntrada = z.infer<typeof opcaoEscolhidaEntradaSchema>;

export const itemPedidoEntradaSchema = z.object({
  produtoId: idSchema,
  quantidade: z
    .number()
    .int('A quantidade deve ser um número inteiro.')
    .min(1, 'A quantidade mínima é 1.')
    .max(QUANTIDADE_MAXIMA_POR_ITEM, 'A quantidade máxima por item é 99.'),
  /** Observação do item (RF03), ex: "tirar picles". `null` quando não há. */
  observacao: z
    .string()
    .trim()
    .min(1, 'Deixe a observação sem valor quando não houver.')
    .max(TAMANHO_MAXIMO_OBSERVACAO, 'A observação deve ter no máximo 140 caracteres.')
    .nullable(),
  opcoes: z
    .array(opcaoEscolhidaEntradaSchema)
    .max(MAXIMO_GRUPOS_POR_PRODUTO * MAXIMO_OPCOES_POR_GRUPO, 'Opções demais no item.')
    .refine(
      (opcoes) => new Set(opcoes.map((opcao) => `${opcao.grupoId}:${opcao.opcaoId}`)).size === opcoes.length,
      'Há opção repetida no item.',
    ),
  /**
   * Preço de uma unidade que o cliente viu: preço base + adicionais, em centavos. **Não entra no cálculo**
   * (RNF08): o servidor calcula o preço pelo cardápio e, se for diferente deste, recusa com
   * CARRINHO_DESATUALIZADO para o cliente ver o preço novo (seção 5.6).
   */
  precoUnitarioEsperado: centavosSchema,
});
export type ItemPedidoEntrada = z.infer<typeof itemPedidoEntradaSchema>;

/** Identificação simples (RF04): só nome e WhatsApp, sem senha nem código. */
export const clientePedidoEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'Informe seu nome.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  /** Só dígitos, DDD + número, sem +55. */
  whatsapp: telefoneSchema,
});
export type ClientePedidoEntrada = z.infer<typeof clientePedidoEntradaSchema>;

/** Tipo de entrega (RF05). Retirada não tem taxa. */
export const entregaPedidoEntradaSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('retirada') }),
  z.object({
    tipo: z.literal('delivery'),
    /**
     * Modo bairro: a taxa é a da zona da cidade e do bairro deste endereço, calculada no servidor (RF11, RNF08).
     * Modo raio: é o Endereço de entrega em texto, para o entregador (p19); a taxa vem do `pontoEntrega`.
     * rc.3: número só dígitos ou `SEM_NUMERO` (resposta R3-4 (b)).
     */
    endereco: enderecoEntregaEntradaSchema,
    /**
     * Taxa por raio (RF16, p19; 12/12/2026): Ponto de entrega confirmado no mapa. Obrigatório com a loja no modo raio;
     * ausente ou `null` no modo bairro. Enviado no modo errado (a loja trocou de modo com o checkout aberto):
     * MODO_ENTREGA_DIFERENTE.
     */
    pontoEntrega: coordenadasSchema.nullable().optional(),
    /**
     * Taxa por raio (seção 5.6, p23; 12/12/2026): taxa de entrega que o cliente viu, em centavos (a `zona.taxa` do CEP
     * ou do bairro escolhido, no modo bairro; a `taxa` de `rotaCalcularEntregaRaio`, no modo raio). **Não entra no
     * cálculo** (RNF08): o servidor recalcula e, se for diferente, recusa com TAXA_ENTREGA_ALTERADA para o cliente ver
     * o valor novo e confirmar de novo.
     */
    taxaEsperada: centavosSchema,
  }),
]);
export type EntregaPedidoEntrada = z.infer<typeof entregaPedidoEntradaSchema>;

/**
 * Forma de pagamento (RF06). `pix` (etapa 3) só com a loja conectada ao provedor PIX (PIX_INDISPONIVEL,
 * campo `pagamento.forma`); o pedido nasce em `aguardando_pagamento` com o QR Code em `pedidoPublicoSchema.pix`.
 */
export const pagamentoPedidoEntradaSchema = z.discriminatedUnion('forma', [
  z.object({
    forma: z.literal('dinheiro'),
    /** "Troco para" (seção 5.3), opcional: `null` = não precisa de troco. Precisa ser >= total. */
    trocoPara: centavosSchema.min(1, 'Informe para quanto precisa de troco.').nullable(),
  }),
  z.object({ forma: z.literal('cartao_entrega') }),
  z.object({
    forma: z.literal('pix'),
    /**
     * Pós-lançamento (RF04; decisão do dono R5-5, 11/12/2026): CPF do pagador, só dígitos. Enviado só quando
     * `lojaPublicaSchema.pixExigeCpf` é `true`; ausente ou `null` nos demais casos. Com o provedor exigindo o CPF e o
     * campo ausente, CPF_PAGADOR_OBRIGATORIO (campo `pagamento.cpf`). Com o provedor que não exige, o servidor o
     * ignora (não vai ao provedor). **Nunca é gravado** nem sai em fila, log, evento ou resposta: só vai ao provedor
     * na criação da cobrança.
     */
    cpf: cpfSchema.nullable().optional(),
  }),
]);
export type PagamentoPedidoEntrada = z.infer<typeof pagamentoPedidoEntradaSchema>;

/**
 * Etapa 5 (RF18): o cupom aplicado no checkout. Um cupom por pedido (seção 5.5).
 */
export const cupomPedidoEntradaSchema = z.object({
  codigo: codigoCupomSchema,
  /**
   * Desconto que o cliente viu, em centavos: o `desconto` de `rotaValidarCupom`. **Não entra no cálculo** (RNF08): o
   * servidor calcula o desconto pelo cupom e pelo subtotal do cardápio e, se for diferente deste, recusa com
   * CUPOM_INVALIDO para o cliente ver o desconto novo (seção 5.6).
   */
  descontoEsperado: centavosSchema,
});
export type CupomPedidoEntrada = z.infer<typeof cupomPedidoEntradaSchema>;

export const criarPedidoEntradaSchema = z.object({
  /**
   * Chave de idempotência (RNF10: "chave de idempotência gerada no checkout"), gerada no navegador com
   * `crypto.randomUUID()` e mantida até o pedido ser criado. A mesma chave na mesma loja devolve o pedido
   * já criado.
   */
  chaveIdempotencia: z.uuid('Chave de idempotência inválida.'),
  cliente: clientePedidoEntradaSchema,
  itens: z
    .array(itemPedidoEntradaSchema)
    .min(1, 'O carrinho está vazio.')
    .max(MAXIMO_ITENS_POR_PEDIDO, 'O pedido aceita no máximo 50 itens.'),
  entrega: entregaPedidoEntradaSchema,
  pagamento: pagamentoPedidoEntradaSchema,
  /** Etapa 5 (RF18). Ausente ou `null`: pedido sem cupom. */
  cupom: cupomPedidoEntradaSchema.nullable().optional(),
});
export type CriarPedidoEntrada = z.infer<typeof criarPedidoEntradaSchema>;

// ---------------------------------------------------------------------------
// Parâmetros
// ---------------------------------------------------------------------------

export const parametrosPedidoPublicoSchema = parametrosLojaPublicaSchema.extend({
  tokenAcompanhamento: tokenAcompanhamentoSchema,
});
export type ParametrosPedidoPublico = z.infer<typeof parametrosPedidoPublicoSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaCriarPedido = {
  metodo: 'POST',
  caminho: '/api/publico/lojas/:slug/pedidos',
  acesso: 'publico',
  descricao:
    'Cria o pedido. Com Dinheiro ou Cartão na Entrega, já no status `novo`, e avisa o painel em tempo real. Com ' +
    'PIX (etapa 3, ARQUITETURA.md, seção 11.16), gera a cobrança no provedor na hora (RNF02), grava o pedido em ' +
    '`aguardando_pagamento` com o QR Code em `pix` e **não** avisa o painel (RF10: só aparece depois de pago). ' +
    'Recalcula tudo no servidor (seção 5.2, RNF08) e confere, nesta ordem (ARQUITETURA.md, seção 11.10): loja ' +
    'recebendo pedidos (LOJA_INDISPONIVEL, RF20); no Delivery, o modo de entrega da tela igual ao da loja ' +
    '(MODO_ENTREGA_DIFERENTE: `pontoEntrega` presente no modo bairro ou ausente no modo raio; 12/12/2026), a ' +
    'disponibilidade (BAIRRO_NAO_ATENDIDO no modo bairro; ENDERECO_FORA_DO_RAIO no modo raio, RF20, p22) e a taxa igual à ' +
    'que o cliente viu (TAXA_ENTREGA_ALTERADA, seção 5.6, p23, campo `entrega.taxaEsperada`); no modo raio a distância ' +
    'é medida de novo do Ponto da loja ao `pontoEntrega`, com a contingência da seção 5.8 (p9), antes da transação; itens, ' +
    'opções e preços iguais aos que o cliente viu (CARRINHO_DESATUALIZADO, seção 5.6, com um detalhe por item no ' +
    'campo `itens.<i>`), cupom valendo e com o desconto que o cliente viu (CUPOM_INVALIDO, RF18, seção 5.6, etapa 5, ' +
    'ARQUITETURA.md, seção 11.29), pedido mínimo sobre o subtotal, só no Delivery (PEDIDO_MINIMO_NAO_ATINGIDO, ' +
    'RF25, dúvida E2-5), troco (TROCO_INSUFICIENTE, seção 5.3, campo `pagamento.trocoPara`), PIX com a loja conectada ' +
    '(PIX_INDISPONIVEL, RF06, RF29, campo `pagamento.forma`), o CPF do pagador quando o provedor da conexão o exige ' +
    '(CPF_PAGADOR_OBRIGATORIO, campo `pagamento.cpf`, RF04, decisão R5-5; o CPF vai só ao provedor e nunca é gravado) ' +
    'e a cobrança gerada no provedor ' +
    '(PROVEDOR_PIX_INDISPONIVEL; repetir com a mesma chave é seguro). Com cupom, reserva o uso na mesma transação ' +
    'do pedido (seção 5.5); o uso é devolvido quando o pedido for Cancelado ou Recusado. Nenhum erro cria pedido. ' +
    'Idempotente (RNF10): uma `chaveIdempotencia` já usada na loja devolve 201 com o pedido já criado, sem conferir ' +
    'nada de novo. Sujeita a limite de requisições por IP (RNF08).',
  entrada: { parametros: parametrosLojaPublicaSchema, corpo: criarPedidoEntradaSchema },
  saida: { status: 201, corpo: pedidoPublicoSchema },
  erros: [
    'VALIDACAO',
    'LOJA_NAO_ENCONTRADA',
    'LOJA_INDISPONIVEL',
    'MODO_ENTREGA_DIFERENTE',
    'BAIRRO_NAO_ATENDIDO',
    'ENDERECO_FORA_DO_RAIO',
    'TAXA_ENTREGA_ALTERADA',
    'CARRINHO_DESATUALIZADO',
    'CUPOM_INVALIDO',
    'PEDIDO_MINIMO_NAO_ATINGIDO',
    'TROCO_INSUFICIENTE',
    'PIX_INDISPONIVEL',
    'CPF_PAGADOR_OBRIGATORIO',
    'PROVEDOR_PIX_INDISPONIVEL',
    'LIMITE_REQUISICOES',
  ],
} as const satisfies DefinicaoRota;

export const rotaObterPedidoAcompanhamento = {
  metodo: 'GET',
  caminho: '/api/publico/lojas/:slug/pedidos/:tokenAcompanhamento',
  acesso: 'publico',
  descricao:
    'Devolve o pedido para a página de acompanhamento (RF17): status, itens, total e previsão (`previsaoEm`, ' +
    'preenchida a partir da confirmação). Em `aguardando_pagamento`, também o PIX Copia e Cola e a validade ' +
    '(`pix`, RF06). Token inexistente ou de outra loja é PEDIDO_NAO_ENCONTRADO. Sem cache.',
  entrada: { parametros: parametrosPedidoPublicoSchema },
  saida: { status: 200, corpo: pedidoPublicoSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'PEDIDO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

export const rotaCancelarPedidoCliente = {
  metodo: 'POST',
  caminho: '/api/publico/lojas/:slug/pedidos/:tokenAcompanhamento/cancelamento',
  acesso: 'publico',
  descricao:
    'O cliente cancela o pedido (RF19), só em `aguardando_pagamento` ou `novo`. O motivo gravado é fixo ' +
    '("Cancelado pelo cliente."), porque o status Cancelado leva motivo (seção 5.1). Em qualquer outro status ' +
    'responde TRANSICAO_STATUS_INVALIDA com a mensagem para falar com a loja (RF19). Avisa o painel e a página de ' +
    'acompanhamento em tempo real. Etapa 3: em `aguardando_pagamento`, o pagamento PIX passa a `cancelado` (um ' +
    'pagamento que chegar depois é estornado, seção 5.4); em `novo` com PIX pago, pede o estorno integral ' +
    '(seção 5.4, ARQUITETURA.md, seção 11.19). Etapa 5: pedido com cupom devolve o uso na mesma transação ' +
    '(seção 5.5, ARQUITETURA.md, seção 11.29).',
  entrada: { parametros: parametrosPedidoPublicoSchema },
  saida: { status: 200, corpo: pedidoPublicoSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'PEDIDO_NAO_ENCONTRADO', 'TRANSICAO_STATUS_INVALIDA'],
} as const satisfies DefinicaoRota;
