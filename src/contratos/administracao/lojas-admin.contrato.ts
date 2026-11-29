/**
 * Etapa 6 - Contas de lojistas vistas pelo Super Admin (RF14: "listar, criar, bloquear e desbloquear contas de
 * lojistas, vendo a situação da assinatura de cada uma"; RF15).
 *
 * O Super Admin não tem tenant próprio: quando age sobre uma loja, o identificador vem no caminho e a rota exige o
 * papel `super_admin` (ARQUITETURA.md, seção 5.3).
 *
 * Primeira versão (abertura da etapa 6): listar e o formato do bloqueio. Segunda versão (respostas de 29/11, seção
 * 12.10): efeito do bloqueio pela resposta E6-1 (a) e criação de conta pela resposta E6-9 (a).
 *
 * Regras completas: ARQUITETURA.md, seção 11.38 (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { centavosSchema, dataHoraSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { situacaoAssinaturaSchema, situacaoLojaSchema } from '../assinaturas/assinatura.contrato';
import { cadastrarLojistaEntradaSchema } from '../autenticacao/autenticacao.contrato';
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
   * botões "Bloquear" e "Desbloquear". Guardado à parte da falta de pagamento (resposta E6-1 (a)): com `false`, a
   * loja ainda pode estar `bloqueada` por falta de pagamento depois da tolerância.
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

/**
 * Segunda versão (RF14: "criar ... contas de lojistas"; resposta E6-9 (a)). Os mesmos campos e regras do cadastro
 * do lojista (RF21), sem a senha: o lojista define a dele pelo link enviado por e-mail, e o Super Admin nunca a
 * conhece (RNF08).
 */
export const criarContaLojistaEntradaSchema = cadastrarLojistaEntradaSchema.omit({ senha: true });
export type CriarContaLojistaEntrada = z.infer<typeof criarContaLojistaEntradaSchema>;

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

/** Resposta do dono à dúvida E6-1 (a) (ARQUITETURA.md, seções 11.37, 11.38 e 12.10). */
export const rotaAlterarBloqueioLoja = {
  metodo: 'PATCH',
  caminho: '/api/admin/lojas/:lojaId/bloqueio',
  acesso: 'super_admin',
  descricao:
    'Bloqueia ou desbloqueia uma loja (RF14). Bloqueada, o cardápio continua visível, o checkout fica desabilitado ' +
    'na hora (aceite do RF14, dúvida 13 (a) da seção 12.2) e o painel do lojista fica somente leitura (E6-2 (a)). ' +
    'O bloqueio é guardado à parte da falta de pagamento (E6-1 (a)): pagar não o desfaz, e desbloquear devolve a ' +
    'loja à situação que a assinatura dá, que pode continuar `bloqueada` por falta de pagamento. A resposta traz ' +
    'a situação já reavaliada. Repetir com o mesmo valor responde 200. Loja inexistente: LOJA_NAO_ENCONTRADA.',
  entrada: { parametros: parametrosLojaAdminSchema, corpo: alterarBloqueioLojaEntradaSchema },
  saida: { status: 200, corpo: lojaAdminSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'LOJA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;

/** Segunda versão: resposta do dono à dúvida E6-9 (a) (ARQUITETURA.md, seções 11.38 e 12.10). */
export const rotaCriarContaLojista = {
  metodo: 'POST',
  caminho: '/api/admin/lojas',
  acesso: 'super_admin',
  descricao:
    'Cria uma conta de lojista (RF14): a loja, o usuário lojista e a assinatura em teste grátis de ' +
    '`DIAS_TESTE_GRATIS` dias (RF32: "toda loja nova"), de forma atômica, como o cadastro (RF21). Não há senha: o ' +
    'lojista recebe por e-mail o link de definir a senha, o mesmo da recuperação de senha (RF22, válido por 1 ' +
    'hora; vencido, ele pede outro em "Esqueci a senha"). Não inicia sessão nem grava cookie. Slug reservado ou ' +
    'fora do formato é VALIDACAO; slug já usado é SLUG_INDISPONIVEL; e-mail já usado é EMAIL_JA_CADASTRADO. ' +
    'Devolve a loja como aparece na lista.',
  entrada: { corpo: criarContaLojistaEntradaSchema },
  saida: { status: 201, corpo: lojaAdminSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'EMAIL_JA_CADASTRADO', 'SLUG_INDISPONIVEL'],
} as const satisfies DefinicaoRota;
