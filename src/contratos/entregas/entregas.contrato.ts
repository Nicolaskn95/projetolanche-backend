/**
 * Etapa 2 - RF11 (gestão das taxas de entrega pelo lojista).
 *
 * Todas as rotas daqui são do painel: as zonas são sempre as da loja da sessão.
 * Uma zona é um bairro de uma cidade, com a taxa fixa cobrada no Delivery (pode ser zero).
 * Bairro não cadastrado é tratado como fora da área de entrega.
 *
 * Comparação (RF11): cidade e bairro são comparados ignorando maiúsculas, acentos e espaços extras
 * (nas pontas e repetidos no meio). A mesma normalização vale para a unicidade da zona e para
 * encontrar a zona do endereço no checkout. O que o lojista digitou é guardado e exibido como veio.
 */
import { z } from 'zod';

import { centavosSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

export const zonaEntregaSchema = z.object({
  id: idSchema,
  cidade: z.string(),
  bairro: z.string(),
  /** Taxa do Delivery para o bairro, em centavos. Zero = entrega grátis. */
  taxa: centavosSchema,
});
export type ZonaEntrega = z.infer<typeof zonaEntregaSchema>;

export const salvarZonaEntregaEntradaSchema = z.object({
  cidade: z
    .string()
    .trim()
    .min(1, 'Informe a cidade.')
    .max(80, 'A cidade deve ter no máximo 80 caracteres.'),
  bairro: z
    .string()
    .trim()
    .min(1, 'Informe o bairro.')
    .max(80, 'O bairro deve ter no máximo 80 caracteres.'),
  taxa: centavosSchema,
});
export type SalvarZonaEntregaEntrada = z.infer<typeof salvarZonaEntregaEntradaSchema>;

export const listaZonasEntregaSchema = z.object({
  /** Todas as zonas da loja, ordenadas por cidade e depois por bairro (já normalizados). */
  zonas: z.array(zonaEntregaSchema),
});
export type ListaZonasEntrega = z.infer<typeof listaZonasEntregaSchema>;

export const parametrosZonaEntregaSchema = z.object({ zonaId: idSchema });
export type ParametrosZonaEntrega = z.infer<typeof parametrosZonaEntregaSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaListarZonasEntrega = {
  metodo: 'GET',
  caminho: '/api/painel/zonas-entrega',
  acesso: 'lojista',
  descricao: 'Lista as zonas de entrega (bairro, cidade e taxa) da loja.',
  entrada: {},
  saida: { status: 200, corpo: listaZonasEntregaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaCriarZonaEntrega = {
  metodo: 'POST',
  caminho: '/api/painel/zonas-entrega',
  acesso: 'lojista',
  descricao:
    'Cadastra um bairro atendido com a sua taxa. Mesma cidade e bairro de uma zona existente, depois da ' +
    'normalização, devolve ZONA_ENTREGA_DUPLICADA (com duas zonas iguais, a comparação do RF11 não teria ' +
    'uma taxa única).',
  entrada: { corpo: salvarZonaEntregaEntradaSchema },
  saida: { status: 201, corpo: zonaEntregaSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'ZONA_ENTREGA_DUPLICADA'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarZonaEntrega = {
  metodo: 'PUT',
  caminho: '/api/painel/zonas-entrega/:zonaId',
  acesso: 'lojista',
  descricao:
    'Substitui cidade, bairro e taxa da zona. Pedidos já criados guardam a cópia da taxa e não mudam. ' +
    'Colidir com outra zona da loja devolve ZONA_ENTREGA_DUPLICADA.',
  entrada: { parametros: parametrosZonaEntregaSchema, corpo: salvarZonaEntregaEntradaSchema },
  saida: { status: 200, corpo: zonaEntregaSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'ZONA_ENTREGA_NAO_ENCONTRADA',
    'ZONA_ENTREGA_DUPLICADA',
  ],
} as const satisfies DefinicaoRota;

export const rotaExcluirZonaEntrega = {
  metodo: 'DELETE',
  caminho: '/api/painel/zonas-entrega/:zonaId',
  acesso: 'lojista',
  descricao:
    'Exclui a zona. O bairro passa a ser tratado como fora da área de entrega. Pedidos já criados não mudam.',
  entrada: { parametros: parametrosZonaEntregaSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'ZONA_ENTREGA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;
