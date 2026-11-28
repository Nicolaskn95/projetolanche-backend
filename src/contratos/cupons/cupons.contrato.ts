/**
 * Etapa 5 - Cupons de desconto da loja, no painel (RF27; campos e regras na seção 5.5 dos requisitos).
 *
 * O lojista cria, edita, ativa ou desativa e exclui cupons, e vê quantas vezes cada um foi usado
 * (`usosRealizados`, aceite do RF27: "o contador de usos sobe a cada pedido que o utiliza"). A validação pelo
 * cliente no checkout (RF18) está em `cupom-publico.contrato.ts`; o cupom no pedido, em
 * `pedidos/pedidos-publico.contrato.ts`.
 *
 * Tipo `percentual` (seção 5.5): PENDENTE DA DÚVIDA E5-1 (casas decimais e arredondamento; ARQUITETURA.md,
 * seção 12.9). Os esquemas abaixo só têm o tipo `valor_fixo`; o `percentual` entra como acréscimo em
 * `descontoCupomSchema` e `TIPOS_CUPOM` quando o dono responder (fatias B43 e F38, bloqueadas).
 *
 * Regras completas: ARQUITETURA.md, seções 11.27 a 11.32 (arquitetura/contratos-etapa-5.md).
 */
import { z } from 'zod';

import { centavosSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Campos do cupom (seção 5.5)
// ---------------------------------------------------------------------------

export const CODIGO_CUPOM_TAMANHO_MINIMO = 3;
export const CODIGO_CUPOM_TAMANHO_MAXIMO = 20;

/**
 * Código do cupom (seção 5.5: "único por loja, sem diferenciar maiúsculas"). Letras sem acento e números, de 3 a
 * 20 caracteres, sem espaço (suposição, seção 12.1). Aceito em maiúsculas ou minúsculas: o back-end grava e
 * compara sempre em maiúsculas, e devolve o código em maiúsculas.
 */
export const codigoCupomSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9]{3,20}$/,
    'Código inválido. Use de 3 a 20 letras sem acento ou números, sem espaços.',
  );
export type CodigoCupom = z.infer<typeof codigoCupomSchema>;

/**
 * Tipos de cupom (seção 5.5: "percentual ou valor fixo"). `percentual` é PENDENTE DA DÚVIDA E5-1 e entra aqui
 * quando o dono responder.
 */
export const TIPOS_CUPOM = ['valor_fixo'] as const;
export const tipoCupomSchema = z.enum(TIPOS_CUPOM);
export type TipoCupom = z.infer<typeof tipoCupomSchema>;

export const ROTULOS_TIPO_CUPOM = {
  valor_fixo: 'Valor fixo',
} as const satisfies Record<TipoCupom, string>;

/**
 * Desconto do cupom, pelo tipo. O desconto incide só sobre o subtotal e é limitado a ele (seções 5.2 e 5.5).
 * PENDENTE DA DÚVIDA E5-1: o ramo `percentual` entra nesta união quando o dono responder.
 */
export const descontoCupomSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('valor_fixo'),
    /** Centavos descontados do subtotal; no pedido, `min(valor, subtotal)` (seção 5.2). */
    valor: centavosSchema.min(1, 'Informe o valor do desconto.'),
  }),
]);
export type DescontoCupom = z.infer<typeof descontoCupomSchema>;

/**
 * Data de validade (seção 5.5), no formato `AAAA-MM-DD`. O cupom vale até o fim desse dia no fuso
 * `FUSO_HORARIO_PADRAO`, inclusive (suposição, seção 12.1).
 */
export const dataValidadeCupomSchema = z.iso.date('Data inválida. Use o formato AAAA-MM-DD.');
export type DataValidadeCupom = z.infer<typeof dataValidadeCupomSchema>;

/** Teto de sanidade do limite total de usos (suposição, seção 12.1). */
export const LIMITE_USOS_CUPOM_MAXIMO = 100_000;

export const salvarCupomEntradaSchema = z.object({
  codigo: codigoCupomSchema,
  desconto: descontoCupomSchema,
  /** `null` = sem data de validade. */
  validoAte: dataValidadeCupomSchema.nullable(),
  /** Subtotal mínimo do pedido, em centavos, comparado ao subtotal antes do desconto e sem a taxa. 0 = sem mínimo. */
  subtotalMinimo: centavosSchema,
  /** Limite total de usos (seção 5.5); `null` = sem limite. */
  limiteUsos: z
    .number()
    .int('O limite de usos deve ser um número inteiro.')
    .min(1, 'O limite de usos deve ser pelo menos 1.')
    .max(LIMITE_USOS_CUPOM_MAXIMO, 'O limite de usos é maior que o permitido.')
    .nullable(),
  /** Um uso por cliente, identificado pelo número de WhatsApp (seção 5.5). */
  umUsoPorCliente: z.boolean(),
});
export type SalvarCupomEntrada = z.infer<typeof salvarCupomEntradaSchema>;

export const cupomSchema = z.object({
  id: idSchema,
  /** Sempre em maiúsculas. */
  codigo: z.string(),
  desconto: descontoCupomSchema,
  validoAte: dataValidadeCupomSchema.nullable(),
  subtotalMinimo: centavosSchema,
  limiteUsos: z.number().int().min(1).nullable(),
  umUsoPorCliente: z.boolean(),
  /**
   * Usos reservados pelos pedidos (RF27: "vê quantas vezes cada um foi usado"). Sobe na criação do pedido, inclusive
   * em Aguardando Pagamento, e desce quando o pedido é Cancelado ou Recusado (seção 5.5).
   */
  usosRealizados: z.number().int().min(0),
  /** Cupom inativo é recusado no checkout. */
  ativo: z.boolean(),
});
export type Cupom = z.infer<typeof cupomSchema>;

export const listaCuponsSchema = z.object({
  /** Todos os cupons da loja, ativos e inativos, na ordem de cadastro. */
  cupons: z.array(cupomSchema),
});
export type ListaCupons = z.infer<typeof listaCuponsSchema>;

export const alterarAtivoCupomEntradaSchema = z.object({ ativo: z.boolean() });
export type AlterarAtivoCupomEntrada = z.infer<typeof alterarAtivoCupomEntradaSchema>;

export const parametrosCupomSchema = z.object({ cupomId: idSchema });
export type ParametrosCupom = z.infer<typeof parametrosCupomSchema>;

// ---------------------------------------------------------------------------
// Rotas (RF27)
// ---------------------------------------------------------------------------

export const rotaListarCupons = {
  metodo: 'GET',
  caminho: '/api/painel/cupons',
  acesso: 'lojista',
  descricao:
    'Lista os cupons da loja (RF27), ativos e inativos, na ordem de cadastro, com quantas vezes cada um foi ' +
    'usado (`usosRealizados`).',
  entrada: {},
  saida: { status: 200, corpo: listaCuponsSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaCriarCupom = {
  metodo: 'POST',
  caminho: '/api/painel/cupons',
  acesso: 'lojista',
  descricao:
    'Cria um cupom (RF27) com os campos da seção 5.5. Nasce ativo e com `usosRealizados: 0`. O código é gravado ' +
    'em maiúsculas; código já usado por outro cupom da loja, sem diferenciar maiúsculas: CUPOM_CODIGO_DUPLICADO ' +
    '(campo `codigo`).',
  entrada: { corpo: salvarCupomEntradaSchema },
  saida: { status: 201, corpo: cupomSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'CUPOM_CODIGO_DUPLICADO'],
} as const satisfies DefinicaoRota;

export const rotaEditarCupom = {
  metodo: 'PUT',
  caminho: '/api/painel/cupons/:cupomId',
  acesso: 'lojista',
  descricao:
    'Edita os campos da seção 5.5 de um cupom (RF27). Não altera `ativo` nem `usosRealizados`, e não muda os ' +
    'pedidos já criados com ele (o pedido guarda a cópia do código e o desconto, seção 5.2). Código de outro ' +
    'cupom da loja: CUPOM_CODIGO_DUPLICADO. Cupom inexistente ou de outra loja: CUPOM_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosCupomSchema, corpo: salvarCupomEntradaSchema },
  saida: { status: 200, corpo: cupomSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'CUPOM_NAO_ENCONTRADO', 'CUPOM_CODIGO_DUPLICADO'],
} as const satisfies DefinicaoRota;

export const rotaAlterarAtivoCupom = {
  metodo: 'PATCH',
  caminho: '/api/painel/cupons/:cupomId/ativo',
  acesso: 'lojista',
  descricao:
    'Ativa ou desativa um cupom (RF27: "desativa"; campo `ativo` da seção 6). Desativar não muda pedidos já ' +
    'criados; o cupom passa a ser recusado no checkout. Repetir com o mesmo valor responde 200. Cupom inexistente ' +
    'ou de outra loja: CUPOM_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosCupomSchema, corpo: alterarAtivoCupomEntradaSchema },
  saida: { status: 200, corpo: cupomSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'CUPOM_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

export const rotaExcluirCupom = {
  metodo: 'DELETE',
  caminho: '/api/painel/cupons/:cupomId',
  acesso: 'lojista',
  descricao:
    'Exclui um cupom (RF27: "exclui"). Os pedidos já criados com ele não mudam (cópia do código e do desconto). ' +
    'Um pedido com o cupom cancelado ou recusado depois da exclusão não devolve uso a cupom nenhum. Cupom ' +
    'inexistente ou de outra loja: CUPOM_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosCupomSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'CUPOM_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;
