/**
 * Índice dos contratos da API. Fonte única da verdade para rotas, eventos e formatos de dados.
 *
 * Esta pasta é copiada, sem alterações, para `src/contratos/` de `projetolanche-backend`
 * e de `projetolanche-frontend`. Mudanças são feitas somente aqui, pelo arquiteto.
 * Decisões de arquitetura e esquema do banco: ARQUITETURA.md.
 *
 * Conteúdo por etapa da seção 8 do documento de requisitos:
 * - Etapa 0: saude
 * - Etapa 1: autenticacao (RF21, RF22), lojas (RF23, RF12), cardapio (RF08, RF01, RF02)
 */

// Base comum
export * from './comum/primitivos';
export * from './comum/slugs-reservados';
export * from './comum/erros';
export * from './comum/rotas';
export * from './comum/imagens';

// Etapa 0
export * from './saude/saude.contrato';

// Etapa 1
export * from './autenticacao/autenticacao.contrato';
export * from './lojas/lojas.contrato';
export * from './cardapio/cardapio.contrato';
export * from './cardapio/cardapio-publico.contrato';
