/**
 * Etapa 6 - Contas de lojistas vistas pelo Super Admin (RF14: "listar, criar, bloquear e desbloquear contas de
 * lojistas, vendo a situação da assinatura de cada uma"; RF15).
 *
 * O Super Admin não tem tenant próprio: quando age sobre uma loja, o identificador vem no caminho e a rota exige o
 * papel `super_admin` (ARQUITETURA.md, seção 5.3).
 *
 * Primeira versão (abertura da etapa 6): listar e o formato do bloqueio. O efeito de bloquear e desbloquear depende
 * da dúvida E6-1 (fatia B50); a criação de conta pelo Super Admin depende da dúvida E6-9 e entra na segunda versão
 * (seção 12.10).
 *
 * Regras completas: ARQUITETURA.md, seção 11.38 (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { centavosSchema, dataHoraSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { situacaoAssinaturaSchema, situacaoLojaSchema } from '../assinaturas/assinatura.contrato';
import { cursorPaginaSchema, paginaEntradaSchema } from '../clientes/clientes.contrato';

/** Lojas por página na lista do Super Admin (suposição, seção 12.1). */
export const TAMANHO_PAGINA_LOJAS_ADMIN = 50;

export const lojaAdminSchema = z.object({
  /** É o `tenantId` da loja. */
  id: idSchema,
  nome: z.string(),
  slug: z.string(),
  criadoEm: dataHoraSchema,
  /** Situação da loja (seção 6). */
  situacao: situacaoLojaSchema,
  /**
   * Se a loja está bloqueada pelo Super Admin (RF14), qualquer que seja a situação da assinatura. Decide entre os
   * botões "Bloquear" e "Desbloquear". Sempre `false` até a fatia B50 (dúvida E6-1).
   */
  bloqueadaPeloSuperAdmin: z.boolean(),
  /** O dono da loja (no MVP, um usuário por loja, seção 1.3 dos requisitos). */
  lojista: z.object({
    nome: z.string(),
    email: z.string(),
  }),
  /** Situação da assinatura (RF14, RF15; aceite do RF15: "vê a situação da assinatura de cada loja"). */
  assinatura: z.object({
    situacao: situacaoAssinaturaSchema,
    fimTeste: dataHoraSchema,
    /** `null` com `sem_assinatura`. */
    plano: z
      .object({
        id: idSchema,
        nome: z.string(),
        valorMensal: centavosSchema,
      })
      .nullable(),
    proximaCobrancaEm: dataHoraSchema.nullable(),
  }),
});
export type LojaAdmin = z.infer<typeof lojaAdminSchema>;

export const listaLojasAdminSchema = z.object({
  /** Lojas da plataforma, da criada mais recentemente para a mais antiga. */
  lojas: z.array(lojaAdminSchema),
  /** `null` quando não há mais páginas. */
  proximoCursor: cursorPaginaSchema.nullable(),
});
export type ListaLojasAdmin = z.infer<typeof listaLojasAdminSchema>;

export const alterarBloqueioLojaEntradaSchema = z.object({ bloqueada: z.boolean() });
export type AlterarBloqueioLojaEntrada = z.infer<typeof alterarBloqueioLojaEntradaSchema>;

export const parametrosLojaAdminSchema = z.object({ lojaId: idSchema });
export type ParametrosLojaAdmin = z.infer<typeof parametrosLojaAdminSchema>;

// ---------------------------------------------------------------------------
// Rotas (RF14, RF15)
// ---------------------------------------------------------------------------

export const rotaListarLojasAdmin = {
  metodo: 'GET',
  caminho: '/api/admin/lojas',
  acesso: 'super_admin',
  descricao:
    'Lista as contas de lojistas (RF14), com a situação da loja e da assinatura de cada uma (RF15), da loja criada ' +
    'mais recentemente para a mais antiga, em páginas de `TAMANHO_PAGINA_LOJAS_ADMIN`. A próxima página é pedida ' +
    'com `?cursor=<proximoCursor>`.',
  entrada: { consulta: paginaEntradaSchema },
  saida: { status: 200, corpo: listaLojasAdminSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

/** Efeito pendente da dúvida E6-1 (seção 12.10): só é implementada nas fatias B50 e F45. */
export const rotaAlterarBloqueioLoja = {
  metodo: 'PATCH',
  caminho: '/api/admin/lojas/:lojaId/bloqueio',
  acesso: 'super_admin',
  descricao:
    'Bloqueia ou desbloqueia uma loja (RF14). Bloqueada, o cardápio continua visível e o checkout fica desabilitado ' +
    'na hora (aceite do RF14, dúvida 13 (a) da seção 12.2). Repetir com o mesmo valor responde 200. A situação ' +
    'depois do desbloqueio e a relação com a falta de pagamento dependem da dúvida E6-1 (seção 12.10). Loja ' +
    'inexistente: LOJA_NAO_ENCONTRADA.',
  entrada: { parametros: parametrosLojaAdminSchema, corpo: alterarBloqueioLojaEntradaSchema },
  saida: { status: 200, corpo: lojaAdminSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'LOJA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;
