/**
 * Etapa 6 - Planos do SaaS, mantidos pelo Super Admin (RF31: "cria e edita planos (nome e valor mensal). Os valores
 * não ficam fixos no código"; entidade Plano da seção 6: nome, valor mensal, ativo).
 *
 * O plano pertence à plataforma e não tem `tenantId` (RNF01, seção 6). Os planos que o lojista pode assinar estão em
 * `assinatura.contrato.ts` (`rotaListarPlanosAssinatura`).
 *
 * Resposta E6-5 (a) (ARQUITETURA.md, seção 12.10): editar o valor ou desativar um plano só muda as assinaturas
 * feitas depois; as que já existem continuam com o valor assinado e continuam valendo com o plano desativado.
 *
 * Regras completas: ARQUITETURA.md, seção 11.34 (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { centavosSchema, dataHoraSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Plano (RF31, seção 6)
// ---------------------------------------------------------------------------

export const salvarPlanoEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'Informe o nome do plano.')
    .max(60, 'O nome do plano deve ter no máximo 60 caracteres.'),
  /** Mensalidade em centavos (RF31: "valor mensal"). Pelo menos R$ 0,01 (suposição, seção 12.1). */
  valorMensal: centavosSchema.min(1, 'Informe o valor mensal.'),
});
export type SalvarPlanoEntrada = z.infer<typeof salvarPlanoEntradaSchema>;

export const planoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  valorMensal: centavosSchema,
  /** Plano inativo não aparece para o lojista assinar (seção 6: "ativo"). */
  ativo: z.boolean(),
  criadoEm: dataHoraSchema,
});
export type Plano = z.infer<typeof planoSchema>;

export const listaPlanosSchema = z.object({
  /** Todos os planos, ativos e inativos, na ordem de cadastro. */
  planos: z.array(planoSchema),
});
export type ListaPlanos = z.infer<typeof listaPlanosSchema>;

export const alterarAtivoPlanoEntradaSchema = z.object({ ativo: z.boolean() });
export type AlterarAtivoPlanoEntrada = z.infer<typeof alterarAtivoPlanoEntradaSchema>;

export const parametrosPlanoSchema = z.object({ planoId: idSchema });
export type ParametrosPlano = z.infer<typeof parametrosPlanoSchema>;

// ---------------------------------------------------------------------------
// Rotas do Super Admin (RF31)
// ---------------------------------------------------------------------------

export const rotaListarPlanos = {
  metodo: 'GET',
  caminho: '/api/admin/planos',
  acesso: 'super_admin',
  descricao: 'Lista todos os planos (RF31), ativos e inativos, na ordem de cadastro.',
  entrada: {},
  saida: { status: 200, corpo: listaPlanosSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaCriarPlano = {
  metodo: 'POST',
  caminho: '/api/admin/planos',
  acesso: 'super_admin',
  descricao: 'Cria um plano (RF31) com nome e valor mensal. Nasce ativo. Nomes repetidos são aceitos.',
  entrada: { corpo: salvarPlanoEntradaSchema },
  saida: { status: 201, corpo: planoSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaEditarPlano = {
  metodo: 'PUT',
  caminho: '/api/admin/planos/:planoId',
  acesso: 'super_admin',
  descricao:
    'Edita nome e valor mensal de um plano (RF31). Não altera `ativo`. O novo valor vale para as próximas ' +
    'assinaturas (aceite do RF31); as que já existem continuam com o valor assinado (resposta E6-5 (a)). ' +
    'Plano inexistente: PLANO_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosPlanoSchema, corpo: salvarPlanoEntradaSchema },
  saida: { status: 200, corpo: planoSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'PLANO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

export const rotaAlterarAtivoPlano = {
  metodo: 'PATCH',
  caminho: '/api/admin/planos/:planoId/ativo',
  acesso: 'super_admin',
  descricao:
    'Ativa ou desativa um plano (campo `ativo` da seção 6). Plano inativo sai da lista que o lojista vê para ' +
    'assinar; as assinaturas já feitas nele continuam valendo (resposta E6-5 (a)). Repetir com o mesmo valor ' +
    'responde 200. Plano inexistente: PLANO_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosPlanoSchema, corpo: alterarAtivoPlanoEntradaSchema },
  saida: { status: 200, corpo: planoSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'PLANO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;
