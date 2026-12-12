/**
 * Etapa 2 - RF16 (endereço de entrega pelo CEP), RF11 e RF05 (taxa pelo bairro), vistos pelo cliente final.
 *
 * Rotas públicas, com a loja identificada pelo slug (RNF03, RNF08).
 * A consulta de CEP é feita pelo back-end, com cache (RNF16): o navegador nunca chama o serviço de CEP.
 * rc.3 (resposta R3-5 do dono, 06/12/2026; fatia B76): ViaCEP primeiro; se indisponível, BrasilAPI; se também
 * indisponível, OpenCEP. A indisponibilidade dos três não impede o pedido (RNF16): a resposta pede que o
 * cliente escolha o bairro na lista de bairros atendidos (`rotaListarBairrosAtendidos`), como manda o RF16.
 */
import { z } from 'zod';

import { cepSchema, ufSchema } from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';
import { parametrosLojaPublicaSchema } from '../cardapio/cardapio-publico.contrato';
import { zonaEntregaSchema } from './entregas.contrato';

// ---------------------------------------------------------------------------
// Bairros atendidos
// ---------------------------------------------------------------------------

/** Bairro atendido pela loja, com a taxa. Mesmo formato da zona do painel. */
export const bairroAtendidoSchema = zonaEntregaSchema;
export type BairroAtendido = z.infer<typeof bairroAtendidoSchema>;

export const bairrosAtendidosSchema = z.object({
  /** Ordenados por cidade e depois por bairro. Lista vazia: nenhum bairro é atendido (RF11). */
  bairros: z.array(bairroAtendidoSchema),
});
export type BairrosAtendidos = z.infer<typeof bairrosAtendidosSchema>;

// ---------------------------------------------------------------------------
// Consulta de CEP
// ---------------------------------------------------------------------------

/**
 * Endereço devolvido pelo serviço de CEP (RF16: rua, bairro e cidade). O cliente completa número,
 * complemento e ponto de referência. `logradouro` é `null` nos CEPs de cidade (CEP único).
 */
export const enderecoCepSchema = z.object({
  cep: cepSchema,
  logradouro: z.string().nullable(),
  bairro: z.string(),
  cidade: z.string(),
  uf: ufSchema,
});
export type EnderecoCep = z.infer<typeof enderecoCepSchema>;

/**
 * Resultado da consulta, por `situacao`:
 * - `atendido`: o bairro do CEP é uma zona da loja; `zona.taxa` é a taxa do Delivery (RF11).
 * - `nao_atendido`: o CEP tem bairro, mas a loja não entrega nele. O Delivery fica bloqueado e o
 *   checkout oferece a Retirada (RF20).
 * - `escolher_bairro`: o CEP não devolveu bairro, o serviço não conhece o CEP ou os serviços estão fora do ar; o cliente
 *   escolhe o bairro na lista de bairros atendidos (RF16).
 */
export const consultaCepSchema = z.discriminatedUnion('situacao', [
  z.object({
    situacao: z.literal('atendido'),
    endereco: enderecoCepSchema,
    zona: bairroAtendidoSchema,
  }),
  z.object({ situacao: z.literal('nao_atendido') }),
  z.object({ situacao: z.literal('escolher_bairro') }),
]);
export type ConsultaCep = z.infer<typeof consultaCepSchema>;

export const parametrosConsultaCepSchema = parametrosLojaPublicaSchema.extend({ cep: cepSchema });
export type ParametrosConsultaCep = z.infer<typeof parametrosConsultaCepSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaListarBairrosAtendidos = {
  metodo: 'GET',
  caminho: '/api/publico/lojas/:slug/entrega/bairros',
  acesso: 'publico',
  descricao:
    'Lista os bairros atendidos pela loja do slug, com a taxa de cada um (RF11). Usada quando o CEP não ' +
    'resolve o bairro (RF16). Slug fora do formato é VALIDACAO; slug sem loja é LOJA_NAO_ENCONTRADA. Taxa por raio ' +
    '(12/12/2026): só no modo bairro; com a loja no modo raio, MODO_ENTREGA_DIFERENTE (as zonas ficam guardadas e ' +
    'inativas, p14).',
  entrada: { parametros: parametrosLojaPublicaSchema },
  saida: { status: 200, corpo: bairrosAtendidosSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'MODO_ENTREGA_DIFERENTE'],
} as const satisfies DefinicaoRota;

export const rotaConsultarCep = {
  metodo: 'GET',
  caminho: '/api/publico/lojas/:slug/entrega/cep/:cep',
  acesso: 'publico',
  descricao:
    'Consulta o CEP (ViaCEP, depois BrasilAPI, depois OpenCEP, com cache, RNF16) e diz se a loja do slug entrega ' +
    'no bairro dele, com a taxa (RF16, RF11). Serviços fora do ar, lentos ou sem o CEP nunca são erro: responde ' +
    '200 com `situacao: escolher_bairro`. Taxa por raio (12/12/2026): só no modo bairro; com a loja no modo raio, ' +
    'MODO_ENTREGA_DIFERENTE (o modo raio usa `rotaConsultarCepRaio`).',
  entrada: { parametros: parametrosConsultaCepSchema },
  saida: { status: 200, corpo: consultaCepSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'MODO_ENTREGA_DIFERENTE'],
} as const satisfies DefinicaoRota;
