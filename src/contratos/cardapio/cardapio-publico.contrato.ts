/**
 * Etapa 1 - RF01 (navegação no cardápio) e RF02 (personalização do item), leitura pública por slug.
 *
 * O cliente final não tem login. A loja é identificada apenas pelo slug da URL (RNF03, RNF08).
 * Uma única chamada devolve tudo o que a página do cardápio precisa: dados e tema da loja,
 * categorias, produtos e os grupos de opções de cada produto.
 */
import { z } from 'zod';

import {
  centavosSchema,
  corHexSchema,
  formatoSlugSchema,
  idSchema,
  telefoneSchema,
} from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';
import { enderecoLojaSchema, horariosSemanaSchema } from '../lojas/lojas.contrato';

// ---------------------------------------------------------------------------
// Loja vista pelo cliente final
// ---------------------------------------------------------------------------

export const lojaPublicaSchema = z.object({
  nome: z.string(),
  slug: z.string(),
  /** URL absoluta do logo, usada também na prévia de link (RNF15). `null` se não houver. */
  logoUrl: z.url().nullable(),
  /** Cor injetada na variável CSS `--cor-principal` (RNF07). */
  corPrincipal: corHexSchema,
  telefone: telefoneSchema.nullable(),
  endereco: enderecoLojaSchema.nullable(),
  horarios: horariosSemanaSchema,
  /**
   * Se a loja está dentro do horário de funcionamento neste instante, calculado no servidor
   * no fuso `FUSO_HORARIO_PADRAO` (RF23). Pausa, bloqueio e próxima abertura entram na etapa 2 (RF20, RF24).
   */
  aberta: z.boolean(),
});
export type LojaPublica = z.infer<typeof lojaPublicaSchema>;

// ---------------------------------------------------------------------------
// Cardápio visto pelo cliente final
// ---------------------------------------------------------------------------

export const opcaoPublicaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Valor somado ao preço do item, em centavos. */
  precoAdicional: centavosSchema,
  /** Opção esgotada aparece marcada e não pode ser escolhida. */
  esgotada: z.boolean(),
});
export type OpcaoPublica = z.infer<typeof opcaoPublicaSchema>;

export const grupoOpcoesPublicoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Mínimo de escolhas: zero = opcional; 1 ou mais = obrigatório (RF02). */
  minimo: z.number().int().min(0),
  /** Máximo de escolhas. Cada opção pode ser escolhida no máximo uma vez. */
  maximo: z.number().int().min(1),
  opcoes: z.array(opcaoPublicaSchema),
});
export type GrupoOpcoesPublico = z.infer<typeof grupoOpcoesPublicoSchema>;

export const produtoPublicoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string(),
  fotoUrl: z.url().nullable(),
  /** Preço base em centavos. O preço do item soma os adicionais escolhidos (seção 5.2). */
  preco: centavosSchema,
  /** Produto esgotado aparece marcado e não pode ser adicionado (RF01). */
  esgotado: z.boolean(),
  /** Grupos de opções do produto, na ordem de exibição. */
  gruposOpcoes: z.array(grupoOpcoesPublicoSchema),
});
export type ProdutoPublico = z.infer<typeof produtoPublicoSchema>;

export const categoriaPublicaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Produtos da categoria, na ordem definida pelo lojista. Nunca vazio. */
  produtos: z.array(produtoPublicoSchema),
});
export type CategoriaPublica = z.infer<typeof categoriaPublicaSchema>;

export const cardapioPublicoSchema = z.object({
  loja: lojaPublicaSchema,
  /** Somente categorias ativas e com pelo menos um produto, na ordem definida pelo lojista. */
  categorias: z.array(categoriaPublicaSchema),
});
export type CardapioPublico = z.infer<typeof cardapioPublicoSchema>;

// ---------------------------------------------------------------------------
// Rota
// ---------------------------------------------------------------------------

export const parametrosLojaPublicaSchema = z.object({ slug: formatoSlugSchema });
export type ParametrosLojaPublica = z.infer<typeof parametrosLojaPublicaSchema>;

export const rotaObterCardapioPublico = {
  metodo: 'GET',
  caminho: '/api/publico/lojas/:slug/cardapio',
  acesso: 'publico',
  descricao:
    'Devolve a loja e o cardápio dela para o cliente final. Só traz dados da loja do slug (RF01). ' +
    'Produtos esgotados e opções esgotadas vêm marcados, não são omitidos. ' +
    'Categorias inativas e categorias sem produto são omitidas. ' +
    'Slug fora do formato é VALIDACAO; slug sem loja é LOJA_NAO_ENCONTRADA. ' +
    'A resposta não pode ficar em cache por mais de 5 segundos (critério de aceite do RF08).',
  entrada: { parametros: parametrosLojaPublicaSchema },
  saida: { status: 200, corpo: cardapioPublicoSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;
