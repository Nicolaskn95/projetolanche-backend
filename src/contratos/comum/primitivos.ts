/**
 * Tipos básicos reutilizados por todos os contratos.
 *
 * Regras gerais dos contratos (valem para todos os arquivos desta pasta):
 * - Importam apenas `zod` (versão 4) e outros arquivos de `contratos/`.
 * - Não fazem conversão de tipo: o tipo de entrada e o de saída de cada esquema são iguais.
 *   A única normalização permitida é `.trim()` em textos.
 * - Valores monetários são inteiros em centavos.
 * - Datas trafegam como texto ISO 8601 em UTC (ex: `2026-11-14T22:30:00.000Z`).
 * - Identificadores de entidades são o ObjectId do MongoDB em texto (24 caracteres hexadecimais).
 */
import { z } from 'zod';

import { SLUGS_RESERVADOS } from './slugs-reservados';

/** Fuso usado para horário de funcionamento e fechamento do faturamento diário (RF23). */
export const FUSO_HORARIO_PADRAO = 'America/Sao_Paulo';

// ---------------------------------------------------------------------------
// Identificador
// ---------------------------------------------------------------------------

export const idSchema = z
  .string()
  .regex(/^[0-9a-f]{24}$/, 'Identificador inválido.');
export type Id = z.infer<typeof idSchema>;

// ---------------------------------------------------------------------------
// Data e hora
// ---------------------------------------------------------------------------

/** Instante em ISO 8601 UTC, como devolvido por `Date.prototype.toISOString()`. */
export const dataHoraSchema = z.iso.datetime();
export type DataHora = z.infer<typeof dataHoraSchema>;

/** Hora do dia no formato `HH:mm` (00:00 a 23:59), no fuso `FUSO_HORARIO_PADRAO`. */
export const horaSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida. Use o formato HH:mm.');
export type Hora = z.infer<typeof horaSchema>;

// ---------------------------------------------------------------------------
// Dinheiro
// ---------------------------------------------------------------------------

/** Teto de sanidade para qualquer valor monetário: R$ 100.000,00. */
export const VALOR_MAXIMO_CENTAVOS = 10_000_000;

/** Valor monetário em centavos inteiros, maior ou igual a zero. */
export const centavosSchema = z
  .number()
  .int('O valor deve ser um número inteiro de centavos.')
  .min(0, 'O valor não pode ser negativo.')
  .max(VALOR_MAXIMO_CENTAVOS, 'O valor é maior que o permitido.');
export type Centavos = z.infer<typeof centavosSchema>;

// ---------------------------------------------------------------------------
// Slug da loja (RF21)
// ---------------------------------------------------------------------------

export const SLUG_TAMANHO_MINIMO = 3;
export const SLUG_TAMANHO_MAXIMO = 40;

/**
 * Formato do slug: letras minúsculas, números e hífen, de 3 a 40 caracteres.
 * Suposição registrada em ARQUITETURA.md: começa e termina com letra ou número.
 * Use este esquema para ler o slug de uma URL.
 */
export const formatoSlugSchema = z
  .string()
  .min(SLUG_TAMANHO_MINIMO, 'O endereço da loja deve ter pelo menos 3 caracteres.')
  .max(SLUG_TAMANHO_MAXIMO, 'O endereço da loja deve ter no máximo 40 caracteres.')
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    'Use apenas letras minúsculas, números e hífen, começando e terminando com letra ou número.',
  );

/** Slug aceito no cadastro: formato válido e fora da lista de palavras reservadas. */
export const slugSchema = formatoSlugSchema.refine(
  (slug) => !SLUGS_RESERVADOS.includes(slug),
  'Este endereço é reservado pelo sistema. Escolha outro.',
);
export type Slug = z.infer<typeof slugSchema>;

// ---------------------------------------------------------------------------
// Credenciais
// ---------------------------------------------------------------------------

/**
 * E-mail. O back-end compara e grava sempre em minúsculas; o front-end envia sem espaços nas pontas.
 */
export const emailSchema = z
  .email('E-mail inválido.')
  .max(254, 'O e-mail deve ter no máximo 254 caracteres.');
export type Email = z.infer<typeof emailSchema>;

export const SENHA_TAMANHO_MINIMO = 8;
export const SENHA_TAMANHO_MAXIMO = 128;

/** Senha nova (cadastro e redefinição). Suposição registrada: de 8 a 128 caracteres. */
export const senhaSchema = z
  .string()
  .min(SENHA_TAMANHO_MINIMO, 'A senha deve ter pelo menos 8 caracteres.')
  .max(SENHA_TAMANHO_MAXIMO, 'A senha deve ter no máximo 128 caracteres.');
export type Senha = z.infer<typeof senhaSchema>;

// ---------------------------------------------------------------------------
// Contato e endereço
// ---------------------------------------------------------------------------

/** Telefone brasileiro só com dígitos: DDD + número (10 ou 11 dígitos). Sem máscara e sem +55. */
export const telefoneSchema = z
  .string()
  .regex(/^\d{10,11}$/, 'Telefone inválido. Informe DDD e número, apenas dígitos.');
export type Telefone = z.infer<typeof telefoneSchema>;

/** CEP só com dígitos (8 dígitos). */
export const cepSchema = z.string().regex(/^\d{8}$/, 'CEP inválido. Informe os 8 dígitos.');
export type Cep = z.infer<typeof cepSchema>;

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export const ufSchema = z.enum(UFS, 'UF inválida.');
export type Uf = z.infer<typeof ufSchema>;

// ---------------------------------------------------------------------------
// Aparência (RF12)
// ---------------------------------------------------------------------------

/** Cor aplicada às lojas que ainda não escolheram a própria (suposição registrada). */
export const COR_PRINCIPAL_PADRAO = '#C2410C';

/** Cor hexadecimal no formato `#RRGGBB`. */
export const corHexSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida. Use o formato #RRGGBB.');

/** Padrões decorativos do fundo do cardápio (RF35). `nenhum` = fundo liso, o padrão. */
export const PADROES_FUNDO = [
  'nenhum',
  'bolinhas',
  'pontilhado',
  'quadriculado',
  'listras',
  'xadrez',
  'ondas',
  'losangos',
  'circulos',
] as const;
export const padraoFundoSchema = z.enum(PADROES_FUNDO, 'Padrão de fundo inválido.');
export type PadraoFundo = z.infer<typeof padraoFundoSchema>;
/** Padrão das lojas que ainda não escolheram (e dos documentos antigos, sem o campo). */
export const PADRAO_FUNDO_PADRAO: PadraoFundo = 'nenhum';

/**
 * Estilos do cabeçalho do cardápio (RF36). `toldo` = faixa na cor da loja com borda de toldo (o de sempre).
 * - `capa`: foto de capa larga com o logo sobreposto na borda de baixo.
 * - `compacto`: barra baixa com logo pequeno e nome, que fica fixa no topo ao rolar.
 * - `cartao`: cartão flutuante com logo, nome e situação, sobre a capa ou a cor da loja.
 * - `parallax`: capa alta que rola mais devagar que o conteúdo.
 * Sem foto de capa, `capa`, `cartao` e `parallax` usam a cor principal (com o padrão de fundo, se houver).
 */
export const ESTILOS_CABECALHO = ['toldo', 'capa', 'compacto', 'cartao', 'parallax'] as const;
export const estiloCabecalhoSchema = z.enum(ESTILOS_CABECALHO, 'Estilo de cabeçalho inválido.');
export type EstiloCabecalho = z.infer<typeof estiloCabecalhoSchema>;
/** Estilo das lojas que ainda não escolheram (e dos documentos antigos, sem o campo). */
export const ESTILO_CABECALHO_PADRAO: EstiloCabecalho = 'toldo';
export type CorHex = z.infer<typeof corHexSchema>;
