/**
 * Etapa 1 - RF08 (gestão do cardápio pelo lojista).
 *
 * Todas as rotas daqui são do painel: o cardápio é sempre o da loja da sessão.
 * Recurso de outra loja é tratado como inexistente (erro `..._NAO_ENCONTRADO`).
 *
 * Modelo:
 * - Categoria tem produtos. A ordem das categorias e a dos produtos dentro da categoria são
 *   definidas pelas rotas de ordenação.
 * - Grupo de opções é uma entidade própria da loja e pode ser usado por vários produtos
 *   (ex: o grupo "Adicionais" em todos os hambúrgueres). Guarda as opções (adicionais e variações).
 * - Produto aponta para os grupos por `gruposOpcoesIds`. A ordem dessa lista é a ordem em que os
 *   grupos aparecem no produto; a ordem de `opcoes` é a ordem em que as opções aparecem no grupo.
 *   Reordenar grupos ou opções é, portanto, salvar o produto ou o grupo com a lista na nova ordem.
 *
 * "Pausar" (RF08): categoria usa `ativa`, produto usa `esgotado`, opção usa `esgotada`.
 */
import { z } from 'zod';

import { CAMPO_ARQUIVO_IMAGEM } from '../comum/imagens';
import { centavosSchema, idSchema } from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Limites
// ---------------------------------------------------------------------------

export const MAXIMO_GRUPOS_POR_PRODUTO = 20;
export const MAXIMO_OPCOES_POR_GRUPO = 50;
export const MAXIMO_ITENS_ORDENACAO = 500;

// ---------------------------------------------------------------------------
// Categoria
// ---------------------------------------------------------------------------

export const categoriaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Posição no cardápio, começando em 0. */
  ordem: z.number().int().min(0),
  /** Categoria inativa não aparece no cardápio público, nem seus produtos. */
  ativa: z.boolean(),
});
export type Categoria = z.infer<typeof categoriaSchema>;

export const salvarCategoriaEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(1, 'Informe o nome da categoria.')
    .max(60, 'O nome da categoria deve ter no máximo 60 caracteres.'),
});
export type SalvarCategoriaEntrada = z.infer<typeof salvarCategoriaEntradaSchema>;

export const definirCategoriaAtivaEntradaSchema = z.object({
  ativa: z.boolean(),
});
export type DefinirCategoriaAtivaEntrada = z.infer<typeof definirCategoriaAtivaEntradaSchema>;

// ---------------------------------------------------------------------------
// Produto
// ---------------------------------------------------------------------------

export const produtoSchema = z.object({
  id: idSchema,
  categoriaId: idSchema,
  nome: z.string(),
  /** Texto vazio quando o produto não tem descrição. */
  descricao: z.string(),
  /** URL pública da foto em WebP, ou `null` se o produto não tem foto. */
  fotoUrl: z.url().nullable(),
  /** Preço base em centavos. */
  preco: centavosSchema,
  esgotado: z.boolean(),
  /** Posição dentro da categoria, começando em 0. */
  ordem: z.number().int().min(0),
  /** Grupos de opções do produto, na ordem de exibição. */
  gruposOpcoesIds: z.array(idSchema),
});
export type Produto = z.infer<typeof produtoSchema>;

/** Usado para criar e para editar o produto. A foto tem rota própria. */
export const salvarProdutoEntradaSchema = z.object({
  categoriaId: idSchema,
  nome: z
    .string()
    .trim()
    .min(1, 'Informe o nome do produto.')
    .max(80, 'O nome do produto deve ter no máximo 80 caracteres.'),
  descricao: z.string().trim().max(500, 'A descrição deve ter no máximo 500 caracteres.'),
  preco: centavosSchema,
  gruposOpcoesIds: z
    .array(idSchema)
    .max(MAXIMO_GRUPOS_POR_PRODUTO, 'O produto aceita no máximo 20 grupos de opções.')
    .refine((ids) => new Set(ids).size === ids.length, 'Há grupo de opções repetido no produto.'),
});
export type SalvarProdutoEntrada = z.infer<typeof salvarProdutoEntradaSchema>;

export const definirProdutoEsgotadoEntradaSchema = z.object({
  esgotado: z.boolean(),
});
export type DefinirProdutoEsgotadoEntrada = z.infer<typeof definirProdutoEsgotadoEntradaSchema>;

// ---------------------------------------------------------------------------
// Grupo de opções e opções (RF02)
// ---------------------------------------------------------------------------

export const opcaoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Valor somado ao preço do item quando a opção é escolhida, em centavos. Pode ser zero. */
  precoAdicional: centavosSchema,
  esgotada: z.boolean(),
});
export type Opcao = z.infer<typeof opcaoSchema>;

export const grupoOpcoesSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Quantidade mínima de escolhas. Zero = grupo opcional; 1 ou mais = variação obrigatória. */
  minimo: z.number().int().min(0),
  /** Quantidade máxima de escolhas. */
  maximo: z.number().int().min(1),
  /** Opções na ordem de exibição. */
  opcoes: z.array(opcaoSchema),
  /** Em quantos produtos o grupo é usado. Serve para avisar antes de excluir. */
  quantidadeProdutos: z.number().int().min(0),
});
export type GrupoOpcoes = z.infer<typeof grupoOpcoesSchema>;

const opcaoNovaEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(1, 'Informe o nome da opção.')
    .max(80, 'O nome da opção deve ter no máximo 80 caracteres.'),
  precoAdicional: centavosSchema,
  esgotada: z.boolean(),
});

const opcaoSalvaEntradaSchema = opcaoNovaEntradaSchema.extend({
  /** Presente para manter uma opção existente; ausente para criar uma nova. */
  id: idSchema.optional(),
});

const camposGrupoOpcoesEntrada = {
  nome: z
    .string()
    .trim()
    .min(1, 'Informe o nome do grupo.')
    .max(60, 'O nome do grupo deve ter no máximo 60 caracteres.'),
  minimo: z
    .number()
    .int('O mínimo deve ser um número inteiro.')
    .min(0, 'O mínimo não pode ser negativo.'),
  maximo: z
    .number()
    .int('O máximo deve ser um número inteiro.')
    .min(1, 'O máximo deve ser pelo menos 1.'),
};

/**
 * Regras do grupo (as duas valem na criação e na edição):
 * - `maximo` maior ou igual a `minimo`;
 * - `minimo` menor ou igual à quantidade de opções, porque cada opção só pode ser
 *   escolhida uma vez (suposição registrada em ARQUITETURA.md).
 */
export const criarGrupoOpcoesEntradaSchema = z
  .object({
    ...camposGrupoOpcoesEntrada,
    opcoes: z
      .array(opcaoNovaEntradaSchema)
      .min(1, 'O grupo precisa de pelo menos uma opção.')
      .max(MAXIMO_OPCOES_POR_GRUPO, 'O grupo aceita no máximo 50 opções.'),
  })
  .refine((grupo) => grupo.maximo >= grupo.minimo, {
    error: 'O máximo de escolhas não pode ser menor que o mínimo.',
    path: ['maximo'],
  })
  .refine((grupo) => grupo.minimo <= grupo.opcoes.length, {
    error: 'O mínimo de escolhas não pode ser maior que a quantidade de opções.',
    path: ['minimo'],
  });
export type CriarGrupoOpcoesEntrada = z.infer<typeof criarGrupoOpcoesEntradaSchema>;

/**
 * Edição do grupo: a lista `opcoes` enviada substitui a atual.
 * Opção com `id` é mantida e atualizada; sem `id` é criada; opção existente que não vier na lista é excluída.
 * O mesmo `id` em duas opções é recusado aqui (VALIDACAO no campo `opcoes`); opções sem `id` não entram na conta.
 */
export const atualizarGrupoOpcoesEntradaSchema = z
  .object({
    ...camposGrupoOpcoesEntrada,
    opcoes: z
      .array(opcaoSalvaEntradaSchema)
      .min(1, 'O grupo precisa de pelo menos uma opção.')
      .max(MAXIMO_OPCOES_POR_GRUPO, 'O grupo aceita no máximo 50 opções.')
      .refine((opcoes) => {
        const ids = opcoes.flatMap((opcao) => opcao.id ?? []);
        return new Set(ids).size === ids.length;
      }, 'Há opção repetida no grupo.'),
  })
  .refine((grupo) => grupo.maximo >= grupo.minimo, {
    error: 'O máximo de escolhas não pode ser menor que o mínimo.',
    path: ['maximo'],
  })
  .refine((grupo) => grupo.minimo <= grupo.opcoes.length, {
    error: 'O mínimo de escolhas não pode ser maior que a quantidade de opções.',
    path: ['minimo'],
  });
export type AtualizarGrupoOpcoesEntrada = z.infer<typeof atualizarGrupoOpcoesEntradaSchema>;

export const definirOpcaoEsgotadaEntradaSchema = z.object({
  esgotada: z.boolean(),
});
export type DefinirOpcaoEsgotadaEntrada = z.infer<typeof definirOpcaoEsgotadaEntradaSchema>;

// ---------------------------------------------------------------------------
// Ordenação
// ---------------------------------------------------------------------------

/**
 * Lista completa dos identificadores na nova ordem. Precisa conter exatamente os
 * itens existentes (todas as categorias da loja, ou todos os produtos da categoria),
 * sem faltar nem sobrar: caso contrário, ORDEM_INVALIDA.
 */
export const ordenarEntradaSchema = z.object({
  ids: z
    .array(idSchema)
    .min(1, 'Informe os itens na nova ordem.')
    .max(MAXIMO_ITENS_ORDENACAO, 'Itens demais para ordenar de uma vez.')
    .refine((ids) => new Set(ids).size === ids.length, 'Há item repetido na ordenação.'),
});
export type OrdenarEntrada = z.infer<typeof ordenarEntradaSchema>;

// ---------------------------------------------------------------------------
// Cardápio completo para a tela de gestão
// ---------------------------------------------------------------------------

export const cardapioPainelSchema = z.object({
  /** Todas as categorias, ativas e inativas, ordenadas por `ordem`. */
  categorias: z.array(categoriaSchema),
  /** Todos os produtos, ordenados pela ordem da categoria e depois por `ordem`. */
  produtos: z.array(produtoSchema),
  /** Todos os grupos de opções da loja, ordenados por nome. */
  gruposOpcoes: z.array(grupoOpcoesSchema),
});
export type CardapioPainel = z.infer<typeof cardapioPainelSchema>;

// ---------------------------------------------------------------------------
// Parâmetros de caminho
// ---------------------------------------------------------------------------

export const parametrosCategoriaSchema = z.object({ categoriaId: idSchema });
export type ParametrosCategoria = z.infer<typeof parametrosCategoriaSchema>;

export const parametrosProdutoSchema = z.object({ produtoId: idSchema });
export type ParametrosProduto = z.infer<typeof parametrosProdutoSchema>;

export const parametrosGrupoOpcoesSchema = z.object({ grupoId: idSchema });
export type ParametrosGrupoOpcoes = z.infer<typeof parametrosGrupoOpcoesSchema>;

export const parametrosOpcaoSchema = z.object({ grupoId: idSchema, opcaoId: idSchema });
export type ParametrosOpcao = z.infer<typeof parametrosOpcaoSchema>;

// ---------------------------------------------------------------------------
// Rotas - leitura
// ---------------------------------------------------------------------------

export const rotaObterCardapioPainel = {
  metodo: 'GET',
  caminho: '/api/painel/cardapio',
  acesso: 'lojista',
  descricao:
    'Devolve o cardápio completo da loja para a tela de gestão: categorias, produtos e grupos de opções.',
  entrada: {},
  saida: { status: 200, corpo: cardapioPainelSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Rotas - categorias
// ---------------------------------------------------------------------------

export const rotaCriarCategoria = {
  metodo: 'POST',
  caminho: '/api/painel/cardapio/categorias',
  acesso: 'lojista',
  descricao: 'Cria uma categoria ativa, no fim da lista.',
  entrada: { corpo: salvarCategoriaEntradaSchema },
  saida: { status: 201, corpo: categoriaSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarCategoria = {
  metodo: 'PUT',
  caminho: '/api/painel/cardapio/categorias/:categoriaId',
  acesso: 'lojista',
  descricao: 'Altera o nome da categoria.',
  entrada: { parametros: parametrosCategoriaSchema, corpo: salvarCategoriaEntradaSchema },
  saida: { status: 200, corpo: categoriaSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'CATEGORIA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;

export const rotaDefinirCategoriaAtiva = {
  metodo: 'PATCH',
  caminho: '/api/painel/cardapio/categorias/:categoriaId/ativa',
  acesso: 'lojista',
  descricao:
    'Ativa ou pausa a categoria. Categoria pausada e seus produtos somem do cardápio público.',
  entrada: { parametros: parametrosCategoriaSchema, corpo: definirCategoriaAtivaEntradaSchema },
  saida: { status: 200, corpo: categoriaSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'CATEGORIA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;

export const rotaExcluirCategoria = {
  metodo: 'DELETE',
  caminho: '/api/painel/cardapio/categorias/:categoriaId',
  acesso: 'lojista',
  descricao:
    'Exclui a categoria. Categoria que ainda tem produtos não é excluída: CATEGORIA_COM_PRODUTOS ' +
    '(suposição registrada em ARQUITETURA.md).',
  entrada: { parametros: parametrosCategoriaSchema },
  saida: { status: 204 },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'CATEGORIA_NAO_ENCONTRADA',
    'CATEGORIA_COM_PRODUTOS',
  ],
} as const satisfies DefinicaoRota;

export const rotaOrdenarCategorias = {
  metodo: 'PUT',
  caminho: '/api/painel/cardapio/ordenacao/categorias',
  acesso: 'lojista',
  descricao:
    'Reordena as categorias. `ids` deve conter todas as categorias da loja, na nova ordem.',
  entrada: { corpo: ordenarEntradaSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'ORDEM_INVALIDA'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Rotas - produtos
// ---------------------------------------------------------------------------

export const rotaCriarProduto = {
  metodo: 'POST',
  caminho: '/api/painel/cardapio/produtos',
  acesso: 'lojista',
  descricao:
    'Cria um produto disponível (não esgotado), sem foto, no fim da categoria. ' +
    'Categoria ou grupo de opções inexistente na loja devolve o erro `..._NAO_ENCONTRADO` correspondente. ' +
    'A foto é enviada depois, pela rota de foto.',
  entrada: { corpo: salvarProdutoEntradaSchema },
  saida: { status: 201, corpo: produtoSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'CATEGORIA_NAO_ENCONTRADA',
    'GRUPO_OPCOES_NAO_ENCONTRADO',
  ],
} as const satisfies DefinicaoRota;

export const rotaAtualizarProduto = {
  metodo: 'PUT',
  caminho: '/api/painel/cardapio/produtos/:produtoId',
  acesso: 'lojista',
  descricao:
    'Substitui os dados do produto. `gruposOpcoesIds` substitui a lista atual, na ordem enviada. ' +
    'Ao mudar de categoria, o produto vai para o fim da nova categoria. Não altera foto nem `esgotado`.',
  entrada: { parametros: parametrosProdutoSchema, corpo: salvarProdutoEntradaSchema },
  saida: { status: 200, corpo: produtoSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'PRODUTO_NAO_ENCONTRADO',
    'CATEGORIA_NAO_ENCONTRADA',
    'GRUPO_OPCOES_NAO_ENCONTRADO',
  ],
} as const satisfies DefinicaoRota;

export const rotaDefinirProdutoEsgotado = {
  metodo: 'PATCH',
  caminho: '/api/painel/cardapio/produtos/:produtoId/esgotado',
  acesso: 'lojista',
  descricao:
    'Marca ou desmarca o produto como esgotado. O cardápio público reflete a mudança em até 5 segundos (RF08).',
  entrada: { parametros: parametrosProdutoSchema, corpo: definirProdutoEsgotadoEntradaSchema },
  saida: { status: 200, corpo: produtoSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'PRODUTO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

export const rotaExcluirProduto = {
  metodo: 'DELETE',
  caminho: '/api/painel/cardapio/produtos/:produtoId',
  acesso: 'lojista',
  descricao: 'Exclui o produto e remove a foto dele do armazenamento.',
  entrada: { parametros: parametrosProdutoSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'PRODUTO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

export const rotaOrdenarProdutos = {
  metodo: 'PUT',
  caminho: '/api/painel/cardapio/ordenacao/categorias/:categoriaId/produtos',
  acesso: 'lojista',
  descricao:
    'Reordena os produtos de uma categoria. `ids` deve conter todos os produtos da categoria, na nova ordem.',
  entrada: { parametros: parametrosCategoriaSchema, corpo: ordenarEntradaSchema },
  saida: { status: 204 },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'CATEGORIA_NAO_ENCONTRADA',
    'ORDEM_INVALIDA',
  ],
} as const satisfies DefinicaoRota;

export const rotaEnviarFotoProduto = {
  metodo: 'PUT',
  caminho: '/api/painel/cardapio/produtos/:produtoId/foto',
  acesso: 'lojista',
  descricao:
    'Envia ou troca a foto do produto, em multipart/form-data. Regras de imagem em comum/imagens.ts (RNF17). ' +
    'A foto anterior é removida do armazenamento. Requisição sem o arquivo é VALIDACAO com campo `arquivo`.',
  entrada: { parametros: parametrosProdutoSchema, arquivo: { campo: CAMPO_ARQUIVO_IMAGEM } },
  saida: { status: 200, corpo: produtoSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'PRODUTO_NAO_ENCONTRADO',
    'IMAGEM_MUITO_GRANDE',
    'FORMATO_IMAGEM_INVALIDO',
  ],
} as const satisfies DefinicaoRota;

export const rotaRemoverFotoProduto = {
  metodo: 'DELETE',
  caminho: '/api/painel/cardapio/produtos/:produtoId/foto',
  acesso: 'lojista',
  descricao:
    'Remove a foto do produto e o arquivo do armazenamento. Responde 204 mesmo que o produto não tenha foto.',
  entrada: { parametros: parametrosProdutoSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'PRODUTO_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Rotas - grupos de opções e opções
// ---------------------------------------------------------------------------

export const rotaCriarGrupoOpcoes = {
  metodo: 'POST',
  caminho: '/api/painel/cardapio/grupos-opcoes',
  acesso: 'lojista',
  descricao:
    'Cria um grupo de opções com suas opções. O grupo só aparece em um produto depois de ser ' +
    'incluído em `gruposOpcoesIds` do produto.',
  entrada: { corpo: criarGrupoOpcoesEntradaSchema },
  saida: { status: 201, corpo: grupoOpcoesSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarGrupoOpcoes = {
  metodo: 'PUT',
  caminho: '/api/painel/cardapio/grupos-opcoes/:grupoId',
  acesso: 'lojista',
  descricao:
    'Substitui os dados do grupo e a lista de opções (criar, editar, excluir e reordenar adicionais). ' +
    'A mudança vale para todos os produtos que usam o grupo. ' +
    '`id` de opção que não pertence ao grupo devolve OPCAO_NAO_ENCONTRADA; `id` de opção repetido é VALIDACAO.',
  entrada: { parametros: parametrosGrupoOpcoesSchema, corpo: atualizarGrupoOpcoesEntradaSchema },
  saida: { status: 200, corpo: grupoOpcoesSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'GRUPO_OPCOES_NAO_ENCONTRADO',
    'OPCAO_NAO_ENCONTRADA',
  ],
} as const satisfies DefinicaoRota;

export const rotaDefinirOpcaoEsgotada = {
  metodo: 'PATCH',
  caminho: '/api/painel/cardapio/grupos-opcoes/:grupoId/opcoes/:opcaoId/esgotada',
  acesso: 'lojista',
  descricao: 'Marca ou desmarca uma opção (adicional ou variação) como esgotada.',
  entrada: { parametros: parametrosOpcaoSchema, corpo: definirOpcaoEsgotadaEntradaSchema },
  saida: { status: 200, corpo: grupoOpcoesSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'GRUPO_OPCOES_NAO_ENCONTRADO',
    'OPCAO_NAO_ENCONTRADA',
  ],
} as const satisfies DefinicaoRota;

export const rotaExcluirGrupoOpcoes = {
  metodo: 'DELETE',
  caminho: '/api/painel/cardapio/grupos-opcoes/:grupoId',
  acesso: 'lojista',
  descricao:
    'Exclui o grupo de opções e o desvincula de todos os produtos que o usam ' +
    '(suposição registrada em ARQUITETURA.md). Use `quantidadeProdutos` para avisar o lojista antes.',
  entrada: { parametros: parametrosGrupoOpcoesSchema },
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'GRUPO_OPCOES_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;
