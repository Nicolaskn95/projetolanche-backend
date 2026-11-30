/**
 * Etapa 5 - Clientes da loja no painel (RF13: "lista de clientes com histórico de pedidos"; entidade Cliente da
 * seção 6: nome, WhatsApp, total de pedidos, data do último pedido).
 *
 * O cliente é criado ou atualizado com cada pedido desde a etapa 2 (ARQUITETURA.md, seção 11.10). Aqui o lojista,
 * controlador dos dados (RNF09), passa a ver a lista e o histórico de cada cliente. Nada daqui é público.
 *
 * O faturamento, a quantidade de pedidos e o ticket médio do RF13 estão em `faturamento/faturamento.contrato.ts`
 * (seção 11.31).
 *
 * Regras completas: ARQUITETURA.md, seção 11.30 (arquitetura/contratos-etapa-5.md).
 *
 * Etapa 7, segunda versão (29/11): `rotaExcluirDadosCliente` (RNF09, seção 11.45). O cliente excluído
 * (`anonimizadoEm` preenchido) não aparece em `rotaListarClientes` nem em `rotaListarPedidosCliente`.
 */
import { z } from 'zod';

import { centavosSchema, dataHoraSchema, idSchema, telefoneSchema } from '../comum/primitivos';
import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { statusPedidoSchema, tipoEntregaSchema } from '../pedidos/pedidos.contrato';

// ---------------------------------------------------------------------------
// Paginação (proteção de desempenho: uma loja pode ter milhares de clientes e de pedidos)
// ---------------------------------------------------------------------------

/** Itens por página (suposição, seção 12.1). */
export const TAMANHO_PAGINA_CLIENTES = 50;
export const TAMANHO_PAGINA_PEDIDOS_CLIENTE = 50;

/**
 * Cursor opaco da próxima página, montado pelo servidor (base64url). O front-end só o repete. Cursor que o servidor
 * não consegue ler responde VALIDACAO no campo `cursor`.
 */
export const cursorPaginaSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,200}$/, 'Página inválida.');
export type CursorPagina = z.infer<typeof cursorPaginaSchema>;

/** Query string das listas paginadas. Sem `cursor`, a primeira página. */
export const paginaEntradaSchema = z.object({
  cursor: cursorPaginaSchema.optional(),
});
export type PaginaEntrada = z.infer<typeof paginaEntradaSchema>;

// ---------------------------------------------------------------------------
// Cliente e histórico
// ---------------------------------------------------------------------------

/** Campos do Cliente da seção 6, menos os endereços (o RF13 não os lista). */
export const clientePainelSchema = z.object({
  id: idSchema,
  /** O último nome informado no checkout. */
  nome: z.string(),
  /** Só dígitos, DDD + número; é a identificação do cliente na loja (RF04). */
  whatsapp: telefoneSchema,
  /** Pedidos criados por este cliente na loja, em qualquer status (seção 6). */
  totalPedidos: z.number().int().min(0),
  /** Instante do último pedido criado. */
  ultimoPedidoEm: dataHoraSchema,
});
export type ClientePainel = z.infer<typeof clientePainelSchema>;

export const listaClientesSchema = z.object({
  /** Clientes da loja, do último pedido mais recente para o mais antigo. */
  clientes: z.array(clientePainelSchema),
  /** `null` quando não há mais páginas. */
  proximoCursor: cursorPaginaSchema.nullable(),
});
export type ListaClientes = z.infer<typeof listaClientesSchema>;

/** Um pedido no histórico do cliente (RF13). */
export const pedidoHistoricoClienteSchema = z.object({
  id: idSchema,
  numero: z.number().int().min(1),
  criadoEm: dataHoraSchema,
  /** Status atual, qualquer um dos nove da seção 5.1. */
  status: statusPedidoSchema,
  tipo: tipoEntregaSchema,
  /** subtotal - desconto + taxa de entrega (seção 5.2). */
  total: centavosSchema,
});
export type PedidoHistoricoCliente = z.infer<typeof pedidoHistoricoClienteSchema>;

export const historicoPedidosClienteSchema = z.object({
  cliente: clientePainelSchema,
  /** Todos os pedidos do cliente na loja, do mais recente para o mais antigo (`criadoEm`). */
  pedidos: z.array(pedidoHistoricoClienteSchema),
  /** `null` quando não há mais páginas. */
  proximoCursor: cursorPaginaSchema.nullable(),
});
export type HistoricoPedidosCliente = z.infer<typeof historicoPedidosClienteSchema>;

export const parametrosClienteSchema = z.object({ clienteId: idSchema });
export type ParametrosCliente = z.infer<typeof parametrosClienteSchema>;

// ---------------------------------------------------------------------------
// Rotas (RF13)
// ---------------------------------------------------------------------------

export const rotaListarClientes = {
  metodo: 'GET',
  caminho: '/api/painel/clientes',
  acesso: 'lojista',
  descricao:
    'Lista os clientes da loja (RF13), do último pedido mais recente para o mais antigo, em páginas de ' +
    '`TAMANHO_PAGINA_CLIENTES`. A próxima página é pedida com `?cursor=<proximoCursor>`.',
  entrada: { consulta: paginaEntradaSchema },
  saida: { status: 200, corpo: listaClientesSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaListarPedidosCliente = {
  metodo: 'GET',
  caminho: '/api/painel/clientes/:clienteId/pedidos',
  acesso: 'lojista',
  descricao:
    'Histórico de pedidos de um cliente da loja (RF13): o cliente e os pedidos dele em qualquer status, do mais ' +
    'recente para o mais antigo, em páginas de `TAMANHO_PAGINA_PEDIDOS_CLIENTE`. Cliente inexistente ou de outra ' +
    'loja: CLIENTE_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosClienteSchema, consulta: paginaEntradaSchema },
  saida: { status: 200, corpo: historicoPedidosClienteSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO', 'CLIENTE_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Etapa 7 - Exclusão dos dados do cliente (RNF09; respostas E7-1, E7-2 e E7-3 (a), seção 12.12)
// Regras completas: ARQUITETURA.md, seção 11.45 (arquitetura/contratos-etapa-7.md).
// ---------------------------------------------------------------------------

/** Mensagem de `CLIENTE_COM_PEDIDO_EM_ANDAMENTO` (resposta E7-3 (a)). */
export const MENSAGEM_CLIENTE_COM_PEDIDO_EM_ANDAMENTO =
  'Este cliente tem pedido em andamento. Exclua os dados depois que ele terminar.';

export const rotaExcluirDadosCliente = {
  metodo: 'DELETE',
  caminho: '/api/painel/clientes/:clienteId',
  acesso: 'lojista',
  descricao:
    'Exclui os dados do cliente a pedido dele (RNF09; o lojista é o controlador, E7-1 (a)). Numa única transação, ' +
    'apaga do cliente o nome, o WhatsApp e os endereços; dos pedidos dele, o nome, o WhatsApp, o endereço de ' +
    'entrega e as observações dos itens; dos usos de cupom desses pedidos, o WhatsApp (E7-2 (a)). Os pedidos ' +
    'ficam com número, itens, valores, pagamento, status e datas, e o cliente sai das listas. Recusada com ' +
    'CLIENTE_COM_PEDIDO_EM_ANDAMENTO enquanto houver pedido fora de `concluido`, `recusado` e `cancelado`; ' +
    'permitida com o painel somente leitura (E7-3 (a)), por isso não lista ERROS_ROTA_ALTERACAO_PAINEL. ' +
    'Cliente inexistente, de outra loja ou já excluído: CLIENTE_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosClienteSchema },
  saida: { status: 204 },
  erros: [
    ...ERROS_ROTA_AUTENTICADA,
    'VALIDACAO',
    'CLIENTE_NAO_ENCONTRADO',
    'CLIENTE_COM_PEDIDO_EM_ANDAMENTO',
  ],
} as const satisfies DefinicaoRota;
