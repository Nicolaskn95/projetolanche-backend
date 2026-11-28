/**
 * Etapa 5 - Validação do cupom pelo cliente final no checkout (RF18; regras na seção 5.5; RNF08: "limite de
 * requisições por IP ... na validação de cupom"; RNF14: testes obrigatórios da validação de cupom).
 *
 * Rota pública, com a loja identificada pelo slug (RNF03, RNF08). Serve para o checkout mostrar o desconto ou o
 * motivo da recusa antes de finalizar. Não reserva uso: a reserva acontece só na criação do pedido (seção 5.5),
 * que valida tudo de novo (seção 5.6).
 *
 * Regras completas: ARQUITETURA.md, seções 11.28 e 11.29 (arquitetura/contratos-etapa-5.md).
 */
import { z } from 'zod';

import { parametrosLojaPublicaSchema } from '../cardapio/cardapio-publico.contrato';
import { centavosSchema, telefoneSchema } from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';
import { codigoCupomSchema } from './cupons.contrato';

export const validarCupomEntradaSchema = z.object({
  /** O que o cliente digitou; comparado sem diferenciar maiúsculas (seção 5.5). */
  codigo: codigoCupomSchema,
  /**
   * Subtotal que o checkout está mostrando (soma dos itens, antes do desconto e sem a taxa), em centavos. Serve só
   * para calcular o desconto exibido e conferir o subtotal mínimo nesta resposta. Não entra no valor cobrado: a
   * criação do pedido recalcula o subtotal pelo cardápio e o desconto pelo cupom (RNF08, seção 5.6).
   */
  subtotal: centavosSchema.min(1, 'O carrinho está vazio.'),
  /**
   * WhatsApp já digitado no checkout (só dígitos, DDD + número), para conferir o "um uso por cliente" (seção 5.5).
   * `null` quando o cliente ainda não informou: a conferência por cliente fica para a criação do pedido.
   */
  whatsapp: telefoneSchema.nullable(),
});
export type ValidarCupomEntrada = z.infer<typeof validarCupomEntradaSchema>;

export const cupomValidadoSchema = z.object({
  /** Código do cupom em maiúsculas, como está cadastrado. */
  codigo: z.string(),
  /**
   * Desconto para o `subtotal` enviado, em centavos, já limitado ao subtotal (seção 5.2). É o valor que o checkout
   * mostra e envia em `cupom.descontoEsperado` ao finalizar.
   */
  desconto: centavosSchema,
});
export type CupomValidado = z.infer<typeof cupomValidadoSchema>;

export const rotaValidarCupom = {
  metodo: 'POST',
  caminho: '/api/publico/lojas/:slug/cupons/validacao',
  acesso: 'publico',
  descricao:
    'Valida um código de cupom no checkout (RF18) e devolve o desconto para o subtotal informado. Cupom que não ' +
    'vale responde CUPOM_INVALIDO, com o motivo em `mensagem` e no detalhe do campo `codigo` (ARQUITETURA.md, ' +
    'seção 11.28): inexistente, inativo, vencido, esgotado, subtotal abaixo do mínimo (com quanto falta) ou, com ' +
    '`whatsapp` informado, já usado por este cliente. Não reserva uso. POST para o WhatsApp não ir para a URL nem ' +
    'para o log de acesso. Sujeita a limite de requisições por IP (RNF08).',
  entrada: { parametros: parametrosLojaPublicaSchema, corpo: validarCupomEntradaSchema },
  saida: { status: 200, corpo: cupomValidadoSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'CUPOM_INVALIDO', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;
