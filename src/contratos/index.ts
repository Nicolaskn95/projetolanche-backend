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
 * - Etapa 2: lojas (RF24, RF25), cardapio-publico (RF20), entregas (RF11, RF16),
 *   pedidos (RF03 a RF06, RF09, RF17, RF19, RF26, RNF10), tempo-real (RF09, RF17)
 * - Etapa 3: pagamentos (RF29, RF10, RF26, seção 5.4, RNF05); PIX acrescentado a pedidos (RF06) e à loja
 *   pública (RF06, RF29)
 * - Etapa 4: whatsapp (RF30, RNF04), entregadores (RF28); entregador acrescentado a pedidos (RF28) e
 *   `whatsapp:atualizado` ao tempo real (RF30)
 * - Etapa 5: cupons (RF27; percentual pela resposta E5-1), cupom-publico (RF18), clientes (RF13), faturamento
 *   (RF13, respostas E5-2 a E5-4); cupom acrescentado à criação do pedido (RF18)
 * - Etapa 6: planos (RF31), assinatura (RF15, RF32, RF33, RNF05 (b)), lojas-admin (RF14, RF15); motivo `bloqueada`
 *   acrescentado ao cardápio público (RF14, RF33). Segunda versão (respostas de 29/11): metricas (RF34),
 *   criação de conta pelo Super Admin (RF14), configuracao-pix (seção 1.1), aviso do RF33 na assinatura e
 *   PAINEL_SOMENTE_LEITURA nas rotas de alteração do painel (`ERROS_ROTA_ALTERACAO_PAINEL`)
 * - Pós-lançamento (rc.2): RF35 e RF36 na loja. rc.3 (`etapas/pos-lancamento/`): prazo de aceite e faixas da
 *   coluna Novo na loja (RF37, item 14), origem do cancelamento e prazo no pedido, cancelados automaticamente
 *   (RF38), troca de senha e `sid` no token (RF39), regra de força da senha, CEP do painel, número do endereço
 * - Taxa de entrega por raio (12/12/2026; RF05, RF11, RF16, RF20, RF28, seções 5.6 e 5.8): entrega-raio (painel),
 *   entrega-raio-publica (cliente), modo de entrega e Ponto da loja na loja, Ponto de entrega e taxa esperada no pedido
 */

// Base comum
export * from './comum/primitivos';
export * from './comum/slugs-reservados';
export * from './comum/erros';
export * from './comum/rotas';
export * from './comum/imagens';
export * from './comum/tempo-real';

// Etapa 0
export * from './saude/saude.contrato';

// Etapa 1
export * from './autenticacao/autenticacao.contrato';
export * from './lojas/lojas.contrato';
export * from './cardapio/cardapio.contrato';
export * from './cardapio/cardapio-publico.contrato';

// Etapa 2
export * from './entregas/entregas.contrato';
export * from './entregas/entrega-publica.contrato';
export * from './pedidos/pedidos.contrato';
export * from './pedidos/pedidos-publico.contrato';
export * from './pedidos/pedidos-painel.contrato';
export * from './tempo-real/tempo-real.contrato';

// Etapa 3
export * from './pagamentos/pagamentos.contrato';

// Etapa 4
export * from './whatsapp/whatsapp.contrato';
export * from './entregadores/entregadores.contrato';

// Etapa 5
export * from './cupons/cupons.contrato';
export * from './cupons/cupom-publico.contrato';
export * from './clientes/clientes.contrato';
export * from './faturamento/faturamento.contrato';

// Etapa 6
export * from './assinaturas/planos.contrato';
export * from './assinaturas/assinatura.contrato';
export * from './administracao/lojas-admin.contrato';
export * from './administracao/metricas.contrato';
export * from './pagamentos/configuracao-pix.contrato';

// Pós-lançamento - taxa de entrega por raio (12/12/2026)
export * from './entregas/entrega-raio.contrato';
export * from './entregas/entrega-raio-publica.contrato';
