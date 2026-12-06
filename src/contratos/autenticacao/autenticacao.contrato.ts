/**
 * Etapa 1 - RF21 (cadastro e login do lojista) e RF22 (recuperação de senha).
 * rc.3 - RF39 e RF14 (troca de senha pelo perfil, com saída imediata dos outros aparelhos) e regra de força da
 * senha nova (`senhaSchema`, item 1). Plano em `etapas/pos-lancamento/` (B74, B77).
 *
 * Sessão (RNF08): o login devolve um token de acesso JWT de curta duração no corpo e grava
 * um cookie httpOnly com o token de renovação. O token de acesso vai no cabeçalho
 * `Authorization: Bearer <token>`. Detalhes em ARQUITETURA.md, seção de autenticação.
 */
import { z } from 'zod';

import {
  emailSchema,
  idSchema,
  senhaSchema,
  SENHA_TAMANHO_MAXIMO,
  slugSchema,
} from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Papéis e sessão
// ---------------------------------------------------------------------------

/** Papéis com login. O cliente final não tem login nem papel de usuário. */
export const papelUsuarioSchema = z.enum(['lojista', 'super_admin']);
export type PapelUsuario = z.infer<typeof papelUsuarioSchema>;

/** Nome do cookie httpOnly que guarda o token de renovação. */
export const NOME_COOKIE_RENOVACAO = 'sessao_renovacao';

/**
 * Conteúdo (payload) do token de acesso JWT, além dos campos padrão `iat` e `exp`.
 * O `tenantId` do lojista vem daqui e de nenhum outro lugar (RNF08).
 */
export const conteudoTokenAcessoSchema = z.discriminatedUnion('papel', [
  z.object({
    /** Identificador do usuário. */
    sub: idSchema,
    papel: z.literal('lojista'),
    tenantId: idSchema,
    /**
     * rc.3 (RF39, resposta R3-8 (b); fatia B74): `_id` da sessão (coleção `sessoes`) que emitiu o token. A cada
     * requisição autenticada e na conexão do tempo real o servidor confere que essa sessão está aberta; sessão
     * encerrada = NAO_AUTENTICADO na hora. Opcional só para o tipo aceitar tokens emitidos antes da rc.3: a partir
     * da B74, token sem `sid` é NAO_AUTENTICADO (o front renova e recebe um token com `sid`).
     */
    sid: idSchema.optional(),
  }),
  z.object({
    sub: idSchema,
    papel: z.literal('super_admin'),
    /** Como no lojista. */
    sid: idSchema.optional(),
  }),
]);
export type ConteudoTokenAcesso = z.infer<typeof conteudoTokenAcessoSchema>;

export const usuarioSessaoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  email: z.string(),
});
export type UsuarioSessao = z.infer<typeof usuarioSessaoSchema>;

export const lojaSessaoSchema = z.object({
  /** É o `tenantId` da loja. */
  id: idSchema,
  nome: z.string(),
  slug: z.string(),
});
export type LojaSessao = z.infer<typeof lojaSessaoSchema>;

const sessaoBaseSchema = z.object({
  /** JWT a enviar em `Authorization: Bearer`. Fica só em memória no front-end. */
  tokenAcesso: z.string(),
  /** Segundos até o token de acesso expirar, contados a partir da resposta. */
  validadeSegundos: z.number().int().min(1),
  usuario: usuarioSessaoSchema,
});

export const sessaoLojistaSchema = sessaoBaseSchema.extend({
  papel: z.literal('lojista'),
  loja: lojaSessaoSchema,
});
export type SessaoLojista = z.infer<typeof sessaoLojistaSchema>;

export const sessaoSuperAdminSchema = sessaoBaseSchema.extend({
  papel: z.literal('super_admin'),
});
export type SessaoSuperAdmin = z.infer<typeof sessaoSuperAdminSchema>;

/** Sessão devolvida por cadastro, login e renovação. Lojista sempre tem loja; Super Admin nunca tem. */
export const sessaoSchema = z.discriminatedUnion('papel', [
  sessaoLojistaSchema,
  sessaoSuperAdminSchema,
]);
export type Sessao = z.infer<typeof sessaoSchema>;

// ---------------------------------------------------------------------------
// Entradas
// ---------------------------------------------------------------------------

export const cadastrarLojistaEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'Informe seu nome.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  email: emailSchema,
  senha: senhaSchema,
  nomeLoja: z
    .string()
    .trim()
    .min(2, 'Informe o nome da loja.')
    .max(80, 'O nome da loja deve ter no máximo 80 caracteres.'),
  slug: slugSchema,
});
export type CadastrarLojistaEntrada = z.infer<typeof cadastrarLojistaEntradaSchema>;

export const entrarEntradaSchema = z.object({
  email: emailSchema,
  /** No login não se aplica a regra de tamanho mínimo, só o teto. */
  senha: z
    .string()
    .min(1, 'Informe a senha.')
    .max(SENHA_TAMANHO_MAXIMO, 'A senha deve ter no máximo 128 caracteres.'),
});
export type EntrarEntrada = z.infer<typeof entrarEntradaSchema>;

export const solicitarRecuperacaoSenhaEntradaSchema = z.object({
  email: emailSchema,
});
export type SolicitarRecuperacaoSenhaEntrada = z.infer<
  typeof solicitarRecuperacaoSenhaEntradaSchema
>;

export const redefinirSenhaEntradaSchema = z.object({
  /** Token recebido no link do e-mail (parâmetro `token` da URL). */
  token: z.string().min(1, 'Link de redefinição inválido.').max(200, 'Link de redefinição inválido.'),
  novaSenha: senhaSchema,
});
export type RedefinirSenhaEntrada = z.infer<typeof redefinirSenhaEntradaSchema>;

/** rc.3 (RF39, RF14): troca de senha pelo perfil. */
export const trocarSenhaEntradaSchema = z.object({
  /** Como no login: sem a regra de senha nova, só o teto. */
  senhaAtual: z
    .string()
    .min(1, 'Informe a senha atual.')
    .max(SENHA_TAMANHO_MAXIMO, 'A senha deve ter no máximo 128 caracteres.'),
  novaSenha: senhaSchema,
});
export type TrocarSenhaEntrada = z.infer<typeof trocarSenhaEntradaSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaCadastrarLojista = {
  metodo: 'POST',
  caminho: '/api/autenticacao/cadastro',
  acesso: 'publico',
  descricao:
    'Cria a loja (situação teste, horários vazios, cor padrão) e o usuário lojista de uma vez, de forma atômica, ' +
    'e, a partir da etapa 6, também a assinatura em teste grátis (RF32, seção 11.35), ' +
    'e já devolve a sessão iniciada, gravando o cookie de renovação. ' +
    'Slug reservado ou fora do formato é VALIDACAO; slug já usado por outra loja é SLUG_INDISPONIVEL. ' +
    'Sujeita a limite de requisições por IP.',
  entrada: { corpo: cadastrarLojistaEntradaSchema },
  saida: { status: 201, corpo: sessaoLojistaSchema },
  erros: ['VALIDACAO', 'EMAIL_JA_CADASTRADO', 'SLUG_INDISPONIVEL', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

export const rotaEntrar = {
  metodo: 'POST',
  caminho: '/api/autenticacao/entrar',
  acesso: 'publico',
  descricao:
    'Login por e-mail e senha, para lojista e Super Admin. Devolve a sessão e grava o cookie de renovação. ' +
    'E-mail inexistente e senha errada devolvem o mesmo erro CREDENCIAIS_INVALIDAS. ' +
    'Sujeita a limite de requisições por IP (RNF08).',
  entrada: { corpo: entrarEntradaSchema },
  saida: { status: 200, corpo: sessaoSchema },
  erros: ['VALIDACAO', 'CREDENCIAIS_INVALIDAS', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

export const rotaRenovarSessao = {
  metodo: 'POST',
  caminho: '/api/autenticacao/renovar',
  acesso: 'cookie_renovacao',
  descricao:
    'Troca o cookie de renovação por um novo token de acesso e devolve a sessão atualizada. ' +
    'O front-end chama ao abrir o painel, pouco antes de o token de acesso expirar e ao receber NAO_AUTENTICADO. ' +
    'Cookie ausente, expirado ou revogado devolve SESSAO_INVALIDA e apaga o cookie.',
  entrada: {},
  saida: { status: 200, corpo: sessaoSchema },
  erros: ['SESSAO_INVALIDA'],
} as const satisfies DefinicaoRota;

export const rotaSair = {
  metodo: 'POST',
  caminho: '/api/autenticacao/sair',
  acesso: 'cookie_renovacao',
  descricao:
    'Encerra a sessão: revoga o token de renovação e apaga o cookie. ' +
    'Responde 204 mesmo que não exista sessão.',
  entrada: {},
  saida: { status: 204 },
  erros: [],
} as const satisfies DefinicaoRota;

export const rotaSolicitarRecuperacaoSenha = {
  metodo: 'POST',
  caminho: '/api/autenticacao/recuperacao-senha',
  acesso: 'publico',
  descricao:
    'Envia ao e-mail informado um link de redefinição de senha válido por 1 hora (RF22). ' +
    'Responde sempre 204, exista ou não uma conta com o e-mail, para não revelar quem é cadastrado. ' +
    'O link aponta para `/painel/redefinir-senha?token=<token>` no front-end. ' +
    'O e-mail é enviado por fila. Sujeita a limite de requisições por IP.',
  entrada: { corpo: solicitarRecuperacaoSenhaEntradaSchema },
  saida: { status: 204 },
  erros: ['VALIDACAO', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

export const rotaRedefinirSenha = {
  metodo: 'POST',
  caminho: '/api/autenticacao/redefinicao-senha',
  acesso: 'publico',
  descricao:
    'Define a nova senha a partir do token do link. O token vale 1 hora e um único uso (RF22). ' +
    'Token inexistente, expirado ou já usado devolve o mesmo erro TOKEN_REDEFINICAO_INVALIDO. ' +
    'Ao redefinir, todas as sessões do usuário são encerradas; não inicia sessão: o usuário faz login em seguida. ' +
    'Sujeita a limite de requisições por IP.',
  entrada: { corpo: redefinirSenhaEntradaSchema },
  saida: { status: 204 },
  erros: ['VALIDACAO', 'TOKEN_REDEFINICAO_INVALIDO', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// rc.3 - Troca de senha pelo perfil (RF39, RF14; fatia B74)
// ---------------------------------------------------------------------------

const DESCRICAO_TROCA_SENHA =
  'Troca a senha do usuário da sessão, conferindo a senha atual (RF39). Encerra na hora todas as outras sessões ' +
  'do usuário (resposta R3-8 (b)): os outros aparelhos recebem NAO_AUTENTICADO na requisição seguinte, a ' +
  'renovação deles responde SESSAO_INVALIDA e as conexões do tempo real dessas sessões são derrubadas. A sessão ' +
  'do token desta requisição (`sid`) continua. O e-mail não muda: não existe rota que o altere. Sujeita a limite ' +
  'de requisições por IP, como as rotas de `/api/autenticacao` (RNF08).';

export const rotaTrocarSenhaLojista = {
  metodo: 'PUT',
  caminho: '/api/painel/senha',
  acesso: 'lojista',
  descricao:
    DESCRICAO_TROCA_SENHA +
    ' Não é alteração do painel: funciona com o painel somente leitura (loja bloqueada).',
  entrada: { corpo: trocarSenhaEntradaSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'SENHA_ATUAL_INCORRETA', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

export const rotaTrocarSenhaSuperAdmin = {
  metodo: 'PUT',
  caminho: '/api/admin/senha',
  acesso: 'super_admin',
  descricao: DESCRICAO_TROCA_SENHA + ' Mesmas regras do lojista (RF14).',
  entrada: { corpo: trocarSenhaEntradaSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'SENHA_ATUAL_INCORRETA', 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;
