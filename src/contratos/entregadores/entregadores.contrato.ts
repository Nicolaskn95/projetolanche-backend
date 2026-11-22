/**
 * Etapa 4 - Entregadores (motoboys) da loja (RF28).
 *
 * O lojista cadastra entregadores com nome e WhatsApp (RF28) e os ativa ou desativa (campo `ativo` da seção 6
 * dos requisitos); só entregador ativo pode ser atribuído a um pedido. A atribuição é feita ao marcar "Saiu
 * para Entrega" (`rotaAvancarStatusPedido`, `pedidos/pedidos-painel.contrato.ts`).
 *
 * PENDENTE DA DÚVIDA E4-3 (ARQUITETURA.md, seção 12.8): editar e excluir entregador. As rotas só entram neste
 * arquivo depois da resposta do dono.
 * PENDENTE DAS DÚVIDAS E4-4 e E4-5: a contagem de entregas por entregador no período (RF28). A rota entra
 * depois da resposta.
 *
 * Regras completas: ARQUITETURA.md, seção 11.25 (arquitetura/contratos-etapa-4.md).
 */
import { z } from 'zod';

import { idSchema, telefoneSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

export const entregadorSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** WhatsApp do entregador, só dígitos (DDD + número), para onde vai a mensagem do despacho (RF28). */
  whatsapp: telefoneSchema,
  /** Só entregador ativo aparece para ser atribuído a um pedido. */
  ativo: z.boolean(),
});
export type Entregador = z.infer<typeof entregadorSchema>;

export const listaEntregadoresSchema = z.object({
  /** Todos os entregadores da loja, ativos e inativos, na ordem de cadastro. */
  entregadores: z.array(entregadorSchema),
});
export type ListaEntregadores = z.infer<typeof listaEntregadoresSchema>;

export const salvarEntregadorEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'O nome deve ter pelo menos 2 caracteres.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  whatsapp: telefoneSchema,
});
export type SalvarEntregadorEntrada = z.infer<typeof salvarEntregadorEntradaSchema>;

export const alterarAtivoEntregadorEntradaSchema = z.object({ ativo: z.boolean() });
export type AlterarAtivoEntregadorEntrada = z.infer<typeof alterarAtivoEntregadorEntradaSchema>;

export const parametrosEntregadorSchema = z.object({ entregadorId: idSchema });
export type ParametrosEntregador = z.infer<typeof parametrosEntregadorSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaListarEntregadores = {
  metodo: 'GET',
  caminho: '/api/painel/entregadores',
  acesso: 'lojista',
  descricao:
    'Lista os entregadores da loja (RF28), ativos e inativos, na ordem de cadastro. O Kanban usa os ativos ' +
    'para a escolha no despacho.',
  entrada: {},
  saida: { status: 200, corpo: listaEntregadoresSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaCriarEntregador = {
  metodo: 'POST',
  caminho: '/api/painel/entregadores',
  acesso: 'lojista',
  descricao: 'Cadastra um entregador com nome e WhatsApp (RF28). Nasce ativo.',
  entrada: { corpo: salvarEntregadorEntradaSchema },
  saida: { status: 201, corpo: entregadorSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAlterarAtivoEntregador = {
  metodo: 'PATCH',
  caminho: '/api/painel/entregadores/:entregadorId/ativo',
  acesso: 'lojista',
  descricao:
    'Ativa ou desativa um entregador (campo `ativo`, seção 6 dos requisitos). Desativar não muda pedido algum: ' +
    'o entregador só deixa de aparecer para novos despachos. Entregador de outra loja: ENTREGADOR_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosEntregadorSchema, corpo: alterarAtivoEntregadorEntradaSchema },
  saida: { status: 200, corpo: entregadorSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'ENTREGADOR_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;
