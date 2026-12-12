/**
 * Padrão único de resposta de erro da API.
 *
 * Toda resposta com status 4xx ou 5xx tem este corpo (única exceção: a rota de saúde,
 * que responde 503 com o próprio corpo de saúde). O front-end decide o que fazer pelo
 * `codigo`, nunca pelo texto de `mensagem`.
 */
import { z } from 'zod';

/** Códigos de erro das etapas 0 a 7. Novos códigos são acrescentados aqui a cada etapa. */
export const CODIGOS_ERRO = [
  // Genéricos
  'VALIDACAO',
  'NAO_AUTENTICADO',
  'ACESSO_NEGADO',
  'ROTA_NAO_ENCONTRADA',
  'LIMITE_REQUISICOES',
  'ERRO_INTERNO',
  // Autenticação (RF21, RF22)
  'CREDENCIAIS_INVALIDAS',
  'SESSAO_INVALIDA',
  'EMAIL_JA_CADASTRADO',
  'SLUG_INDISPONIVEL',
  'TOKEN_REDEFINICAO_INVALIDO',
  // Loja (RF23, RF12)
  'LOJA_NAO_ENCONTRADA',
  'HORARIOS_SOBREPOSTOS',
  // Cardápio (RF08)
  'CATEGORIA_NAO_ENCONTRADA',
  'PRODUTO_NAO_ENCONTRADO',
  'GRUPO_OPCOES_NAO_ENCONTRADO',
  'OPCAO_NAO_ENCONTRADA',
  'CATEGORIA_COM_PRODUTOS',
  'ORDEM_INVALIDA',
  // Imagens (RNF17)
  'IMAGEM_MUITO_GRANDE',
  'FORMATO_IMAGEM_INVALIDO',
  // Etapa 2 - Zonas de entrega (RF11)
  'ZONA_ENTREGA_NAO_ENCONTRADA',
  'ZONA_ENTREGA_DUPLICADA',
  // Etapa 2 - Pedidos (RF03 a RF06, RF09, RF16, RF17, RF19, RF20, RF25, RF26, seção 5.6)
  'PEDIDO_NAO_ENCONTRADO',
  'LOJA_INDISPONIVEL',
  'CARRINHO_DESATUALIZADO',
  'BAIRRO_NAO_ATENDIDO',
  'PEDIDO_MINIMO_NAO_ATINGIDO',
  'TROCO_INSUFICIENTE',
  'TRANSICAO_STATUS_INVALIDA',
  // Etapa 3 - PIX (RF06, RF10, RF26, RF29, seção 5.4, RNF08)
  'PIX_INDISPONIVEL',
  'PROVEDOR_PIX_INDISPONIVEL',
  'ESTADO_CONEXAO_INVALIDO',
  'CONEXAO_PIX_RECUSADA',
  'ASSINATURA_WEBHOOK_INVALIDA',
  'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO',
  // Etapa 4 - WhatsApp e entregadores (RF28, RF30, RNF04, RNF08)
  'WHATSAPP_INDISPONIVEL',
  'TOKEN_WEBHOOK_INVALIDO',
  'ENTREGADOR_NAO_ENCONTRADO',
  'ENTREGADOR_INATIVO',
  // Etapa 5 - Cupons e clientes (RF13, RF18, RF27, seções 5.5 e 5.6)
  'CUPOM_NAO_ENCONTRADO',
  'CUPOM_CODIGO_DUPLICADO',
  'CUPOM_INVALIDO',
  'CLIENTE_NAO_ENCONTRADO',
  // Etapa 6 - Super Admin e assinaturas (RF14, RF15, RF31 a RF33, RNF05)
  'PLANO_NAO_ENCONTRADO',
  'COBRANCA_ASSINATURA_INDISPONIVEL',
  'PAINEL_SOMENTE_LEITURA',
  // Etapa 6, segunda versão (respostas E6-6 (a) e E6-11 (a), seção 12.10)
  'ASSINATURA_JA_AUTORIZADA',
  'PIX_DESATIVADO_PLATAFORMA',
  // Etapa 7 - Exclusão dos dados do cliente (RNF09; respostas E7-1 a E7-3 (a), seção 12.12)
  'CLIENTE_COM_PEDIDO_EM_ANDAMENTO',
  // rc.3 - Troca de senha pelo perfil (RF39, RF14; fatia B74)
  'SENHA_ATUAL_INCORRETA',
  // Pós-lançamento - CPF do pagador no PIX do PagBank (RF04, decisão R5-5 de 11/12/2026; fatias B80 e F81)
  'CPF_PAGADOR_OBRIGATORIO',
  // Pós-lançamento - Taxa de entrega por raio (RF05, RF11, RF16, RF20, seções 5.6 e 5.8; decidido pelo dono em
  // 12/12/2026; ARQUITETURA.md, seção 12.13; fatias B82 a B86 e F82 a F85)
  'MODO_ENTREGA_DIFERENTE',
  'ENDERECO_FORA_DO_RAIO',
  'TAXA_ENTREGA_ALTERADA',
  'MODO_RAIO_INCOMPLETO',
  'PONTO_LOJA_OBRIGATORIO',
] as const;

export const codigoErroSchema = z.enum(CODIGOS_ERRO);
export type CodigoErro = z.infer<typeof codigoErroSchema>;

/**
 * Status HTTP de cada código. Cada código tem um único status.
 *
 * - 400: entrada mal formada (falhou no esquema Zod).
 * - 401: sem sessão válida. `NAO_AUTENTICADO` pede renovação do token de acesso;
 *        `SESSAO_INVALIDA` pede novo login.
 * - 403: sessão válida, mas sem permissão para a rota. Etapa 6: `PAINEL_SOMENTE_LEITURA`, alteração no painel
 *        de loja com o painel somente leitura (RF33; RF14 pela E6-2 (a)); as rotas que o devolvem são as que
 *        listam `ERROS_ROTA_ALTERACAO_PAINEL` (resposta E6-3 (b), `comum/rotas.ts`).
 * - 404: recurso inexistente ou de outra loja (nunca se revela que existe em outra loja).
 * - 409: conflito com o estado atual (unicidade, recurso em uso). Etapa 6: `ASSINATURA_JA_AUTORIZADA` (assinar
 *        com uma assinatura já autorizada, E6-6 (a)) e `PIX_DESATIVADO_PLATAFORMA` (conectar o PIX com o PIX da
 *        plataforma desligado pelo Super Admin, E6-11 (a)). Etapa 7: `CLIENTE_COM_PEDIDO_EM_ANDAMENTO` (excluir os
 *        dados de um cliente com pedido fora de Concluído, Recusado ou Cancelado, E7-3 (a)).
 * - 422: entrada bem formada que viola uma regra de negócio. Pós-lançamento: `CPF_PAGADOR_OBRIGATORIO` (pedido PIX sem
 *        CPF quando o provedor exige o CPF do pagador, decisão R5-5).
 * - Taxa por raio (12/12/2026): `MODO_ENTREGA_DIFERENTE` (409: a tela usa um modo de entrega e a loja está no outro;
 *        o front relê a loja e refaz o endereço), `TAXA_ENTREGA_ALTERADA` (409: a taxa mudou desde a tela, seção 5.6),
 *        `ENDERECO_FORA_DO_RAIO` (422: distância de rota acima do raio, RF20), `MODO_RAIO_INCOMPLETO` (422: ativar o
 *        raio sem ponto da loja ou sem faixa, RF11) e `PONTO_LOJA_OBRIGATORIO` (422: no modo raio, endereço novo da
 *        loja sem o pino novo, RF11).
 * - 503 (etapa 3): o provedor PIX não respondeu ou falhou; repetir a mesma requisição é seguro.
 *        Etapa 4: idem para a Evolution API (`WHATSAPP_INDISPONIVEL`). Etapa 6: idem para a cobrança da
 *        assinatura no Mercado Pago (`COBRANCA_ASSINATURA_INDISPONIVEL`).
 */
export const STATUS_HTTP_POR_CODIGO_ERRO = {
  VALIDACAO: 400,
  NAO_AUTENTICADO: 401,
  ACESSO_NEGADO: 403,
  ROTA_NAO_ENCONTRADA: 404,
  LIMITE_REQUISICOES: 429,
  ERRO_INTERNO: 500,
  CREDENCIAIS_INVALIDAS: 401,
  SESSAO_INVALIDA: 401,
  EMAIL_JA_CADASTRADO: 409,
  SLUG_INDISPONIVEL: 409,
  TOKEN_REDEFINICAO_INVALIDO: 422,
  LOJA_NAO_ENCONTRADA: 404,
  HORARIOS_SOBREPOSTOS: 422,
  CATEGORIA_NAO_ENCONTRADA: 404,
  PRODUTO_NAO_ENCONTRADO: 404,
  GRUPO_OPCOES_NAO_ENCONTRADO: 404,
  OPCAO_NAO_ENCONTRADA: 404,
  CATEGORIA_COM_PRODUTOS: 409,
  ORDEM_INVALIDA: 422,
  IMAGEM_MUITO_GRANDE: 413,
  FORMATO_IMAGEM_INVALIDO: 415,
  ZONA_ENTREGA_NAO_ENCONTRADA: 404,
  ZONA_ENTREGA_DUPLICADA: 409,
  PEDIDO_NAO_ENCONTRADO: 404,
  LOJA_INDISPONIVEL: 409,
  CARRINHO_DESATUALIZADO: 409,
  BAIRRO_NAO_ATENDIDO: 422,
  PEDIDO_MINIMO_NAO_ATINGIDO: 422,
  TROCO_INSUFICIENTE: 422,
  TRANSICAO_STATUS_INVALIDA: 422,
  PIX_INDISPONIVEL: 409,
  PROVEDOR_PIX_INDISPONIVEL: 503,
  ESTADO_CONEXAO_INVALIDO: 422,
  CONEXAO_PIX_RECUSADA: 422,
  ASSINATURA_WEBHOOK_INVALIDA: 401,
  PEDIDOS_PIX_AGUARDANDO_PAGAMENTO: 409,
  WHATSAPP_INDISPONIVEL: 503,
  TOKEN_WEBHOOK_INVALIDO: 401,
  ENTREGADOR_NAO_ENCONTRADO: 404,
  ENTREGADOR_INATIVO: 422,
  CUPOM_NAO_ENCONTRADO: 404,
  CUPOM_CODIGO_DUPLICADO: 409,
  CUPOM_INVALIDO: 422,
  CLIENTE_NAO_ENCONTRADO: 404,
  PLANO_NAO_ENCONTRADO: 404,
  COBRANCA_ASSINATURA_INDISPONIVEL: 503,
  PAINEL_SOMENTE_LEITURA: 403,
  ASSINATURA_JA_AUTORIZADA: 409,
  PIX_DESATIVADO_PLATAFORMA: 409,
  CLIENTE_COM_PEDIDO_EM_ANDAMENTO: 409,
  SENHA_ATUAL_INCORRETA: 422,
  CPF_PAGADOR_OBRIGATORIO: 422,
  MODO_ENTREGA_DIFERENTE: 409,
  ENDERECO_FORA_DO_RAIO: 422,
  TAXA_ENTREGA_ALTERADA: 409,
  MODO_RAIO_INCOMPLETO: 422,
  PONTO_LOJA_OBRIGATORIO: 422,
} as const satisfies Record<CodigoErro, number>;

/**
 * Detalhe de um erro, usado principalmente em `VALIDACAO`.
 * `campo` é o caminho do campo na entrada, com ponto como separador
 * (ex: `slug`, `horarios.sexta.0.fechamento`, `opcoes.2.nome`). Vazio quando o erro é do corpo inteiro.
 */
export const detalheErroSchema = z.object({
  campo: z.string(),
  mensagem: z.string(),
});
export type DetalheErro = z.infer<typeof detalheErroSchema>;

export const respostaErroSchema = z.object({
  /** Identificador estável do erro, para o código do front-end. */
  codigo: codigoErroSchema,
  /** Texto em português pronto para ser exibido ao usuário. */
  mensagem: z.string(),
  /** Sempre presente; lista vazia quando não há detalhe por campo. */
  detalhes: z.array(detalheErroSchema),
});
export type RespostaErro = z.infer<typeof respostaErroSchema>;
