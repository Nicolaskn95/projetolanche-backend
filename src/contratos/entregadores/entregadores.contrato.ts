/**
 * Etapa 4 - Entregadores (motoboys) da loja (RF28).
 *
 * O lojista cadastra entregadores com nome e WhatsApp (RF28), edita nome e WhatsApp (resposta E4-3 (a), sem
 * excluir), ativa ou desativa (campo `ativo` da seção 6 dos requisitos; só entregador ativo pode ser atribuído a
 * um pedido) e consulta quantas entregas concluídas cada entregador fez no período (respostas E4-4 (a) e E4-5 (a)).
 * A atribuição ao pedido é feita ao marcar "Saiu para Entrega" (`rotaAvancarStatusPedido`,
 * `pedidos/pedidos-painel.contrato.ts`).
 *
 * Regras completas: ARQUITETURA.md, seções 11.25 e 12.8 (arquitetura/contratos-etapa-4.md, decisoes/etapa-4.md).
 */
import { z } from 'zod';

import { idSchema, telefoneSchema } from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

export const entregadorSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** WhatsApp do entregador, só dígitos (DDD + número), para onde vai a mensagem do despacho (RF28). */
  whatsapp: telefoneSchema,
  /** Só entregador ativo aparece para ser atribuído a um pedido. */
  ativo: z.boolean(),
});
export type Entregador = z.infer<typeof entregadorSchema>;

export const listaEntregadoresSchema = z.object({
  /** Todos os entregadores da loja, ativos e inativos, na ordem de cadastro. */
  entregadores: z.array(entregadorSchema),
});
export type ListaEntregadores = z.infer<typeof listaEntregadoresSchema>;

export const salvarEntregadorEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'O nome deve ter pelo menos 2 caracteres.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
  whatsapp: telefoneSchema,
});
export type SalvarEntregadorEntrada = z.infer<typeof salvarEntregadorEntradaSchema>;

export const alterarAtivoEntregadorEntradaSchema = z.object({ ativo: z.boolean() });
export type AlterarAtivoEntregadorEntrada = z.infer<typeof alterarAtivoEntregadorEntradaSchema>;

export const parametrosEntregadorSchema = z.object({ entregadorId: idSchema });
export type ParametrosEntregador = z.infer<typeof parametrosEntregadorSchema>;

// ---------------------------------------------------------------------------
// Contagem de entregas por entregador no período (RF28, E4-4 (a), E4-5 (a))
// ---------------------------------------------------------------------------

/**
 * Data civil no formato `AAAA-MM-DD`, interpretada como dia inteiro no fuso `FUSO_HORARIO_PADRAO`
 * (`America/Sao_Paulo`, resposta E4-4 (a)).
 */
export const dataPeriodoSchema = z.iso.date('Data inválida. Use o formato AAAA-MM-DD.');
export type DataPeriodo = z.infer<typeof dataPeriodoSchema>;

export const contarEntregasPorEntregadorEntradaSchema = z
  .object({
    /** Primeiro dia incluído na contagem (`00:00` no fuso `FUSO_HORARIO_PADRAO`). */
    dataInicio: dataPeriodoSchema,
    /** Último dia incluído na contagem (até o fim do dia no fuso `FUSO_HORARIO_PADRAO`). */
    dataFim: dataPeriodoSchema,
  })
  .refine((periodo) => periodo.dataInicio <= periodo.dataFim, {
    error: 'A data final não pode ser anterior à data inicial.',
    path: ['dataFim'],
  });
export type ContarEntregasPorEntregadorEntrada = z.infer<typeof contarEntregasPorEntregadorEntradaSchema>;

export const contagemEntregasEntregadorSchema = z.object({
  entregadorId: idSchema,
  nome: z.string(),
  ativo: z.boolean(),
  /**
   * Pedidos da loja com este entregador atribuído que chegaram a `concluido` cuja conclusão (`concluidoEm`) caiu
   * entre `dataInicio` e `dataFim` no fuso `FUSO_HORARIO_PADRAO` (respostas E4-4 (a) e E4-5 (a)). Zero quando não
   * houve entrega concluída no período.
   */
  entregasConcluidas: z.number().int().min(0),
});
export type ContagemEntregasEntregador = z.infer<typeof contagemEntregasEntregadorSchema>;

export const contagemEntregasPeriodoSchema = z.object({
  dataInicio: dataPeriodoSchema,
  dataFim: dataPeriodoSchema,
  /** Todos os entregadores da loja, ativos e inativos, na ordem de cadastro, com a contagem no período. */
  entregadores: z.array(contagemEntregasEntregadorSchema),
});
export type ContagemEntregasPeriodo = z.infer<typeof contagemEntregasPeriodoSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaListarEntregadores = {
  metodo: 'GET',
  caminho: '/api/painel/entregadores',
  acesso: 'lojista',
  descricao:
    'Lista os entregadores da loja (RF28), ativos e inativos, na ordem de cadastro. O Kanban usa os ativos ' +
    'para a escolha no despacho.',
  entrada: {},
  saida: { status: 200, corpo: listaEntregadoresSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaCriarEntregador = {
  metodo: 'POST',
  caminho: '/api/painel/entregadores',
  acesso: 'lojista',
  descricao: 'Cadastra um entregador com nome e WhatsApp (RF28). Nasce ativo.',
  entrada: { corpo: salvarEntregadorEntradaSchema },
  saida: { status: 201, corpo: entregadorSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAlterarAtivoEntregador = {
  metodo: 'PATCH',
  caminho: '/api/painel/entregadores/:entregadorId/ativo',
  acesso: 'lojista',
  descricao:
    'Ativa ou desativa um entregador (campo `ativo`, seção 6 dos requisitos). Desativar não muda pedido algum: ' +
    'o entregador só deixa de aparecer para novos despachos. Entregador de outra loja: ENTREGADOR_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosEntregadorSchema, corpo: alterarAtivoEntregadorEntradaSchema },
  saida: { status: 200, corpo: entregadorSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'ENTREGADOR_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

/** Resposta do dono à dúvida E4-3: (a) (ARQUITETURA.md, seções 11.25 e 12.8). */
export const rotaEditarEntregador = {
  metodo: 'PUT',
  caminho: '/api/painel/entregadores/:entregadorId',
  acesso: 'lojista',
  descricao:
    'Edita nome e WhatsApp de um entregador cadastrado (RF28, resposta E4-3 (a)). Não altera `ativo` nem a ' +
    'cópia já gravada nos pedidos despachados (ARQUITETURA-BANCO.md, seção 4.10). Não há rota de excluir: ' +
    'desativar tira o entregador de novos despachos preservando o histórico. Entregador inexistente ou de ' +
    'outra loja: ENTREGADOR_NAO_ENCONTRADO.',
  entrada: { parametros: parametrosEntregadorSchema, corpo: salvarEntregadorEntradaSchema },
  saida: { status: 200, corpo: entregadorSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'ENTREGADOR_NAO_ENCONTRADO'],
} as const satisfies DefinicaoRota;

/** Respostas do dono às dúvidas E4-4 e E4-5: (a) nas duas (ARQUITETURA.md, seções 11.25 e 12.8). */
export const rotaContarEntregasPorEntregador = {
  metodo: 'GET',
  caminho: '/api/painel/entregadores/entregas',
  acesso: 'lojista',
  descricao:
    'Mostra quantas entregas cada entregador da loja fez no período `[dataInicio, dataFim]` (RF28, respostas ' +
    'E4-4 (a) e E4-5 (a)). As datas são dias inteiros no fuso `FUSO_HORARIO_PADRAO` (`America/Sao_Paulo`). ' +
    'Contam apenas os pedidos com o entregador atribuído que chegaram a `concluido`, filtrados por ' +
    '`concluidoEm` no período; pedido cancelado depois do despacho ou sem entregador não entra. Devolve todos ' +
    'os entregadores da loja (ativos e inativos, na ordem de cadastro), com `0` quando não concluíram entrega ' +
    'no período.',
  entrada: { consulta: contarEntregasPorEntregadorEntradaSchema },
  saida: { status: 200, corpo: contagemEntregasPeriodoSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;
