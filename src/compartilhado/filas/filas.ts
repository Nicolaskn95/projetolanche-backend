import type { DefaultJobOptions } from 'bullmq';
import { registrarErro } from '../observabilidade/registrar-erro';

/**
 * Nomes das filas do BullMQ e dos seus jobs, em um único lugar (ARQUITETURA.md, seção 7.3).
 * Minúsculas com hífen: o BullMQ não aceita `:` no nome da fila.
 */
export const FILA_ENVIO_EMAIL = 'envio-email';

export const JOBS_ENVIO_EMAIL = {
  redefinicaoSenha: 'redefinicao-senha',
  contaCriada: 'conta-criada',
  avisoAssinatura: 'aviso-assinatura',
} as const;

export type JobEnvioEmail =
  (typeof JOBS_ENVIO_EMAIL)[keyof typeof JOBS_ENVIO_EMAIL];

/** Filas do PIX (etapa 3, seção 11.20 do ARQUITETURA.md). */
export const FILA_WEBHOOKS_PIX = 'webhooks-pix';
export const FILA_EXPIRACAO_PIX = 'expiracao-pix';
export const FILA_ESTORNOS_PIX = 'estornos-pix';

export const JOBS_WEBHOOKS_PIX = {
  notificacaoPagamento: 'notificacao-pagamento',
} as const;

export const JOBS_ESTORNOS_PIX = {
  estornarPagamento: 'estornar-pagamento',
} as const;

export const JOBS_EXPIRACAO_PIX = {
  expirarPagamento: 'expirar-pagamento',
  varrerPagamentos: 'varrer-pagamentos',
} as const;

/** A varredura de PIX vencido sem job roda a cada 5 minutos (seção 11.18; suposição da seção 12.1). */
export const INTERVALO_VARREDURA_PIX_MS = 5 * 60_000;

/** Cancelamento automático por falta de resposta (RF37, seção 5.7; B70). */
export const FILA_CANCELAMENTO_AUTOMATICO = 'cancelamento-automatico';

export const JOBS_CANCELAMENTO_AUTOMATICO = {
  cancelarPorFaltaDeResposta: 'cancelar-por-falta-de-resposta',
  varrerPedidosNovos: 'varrer-pedidos-novos',
} as const;

/** A varredura dos pedidos novos com o prazo vencido roda a cada 1 minuto (suposição da seção 12.13). */
export const INTERVALO_VARREDURA_PEDIDOS_NOVOS_MS = 60_000;

/** `jobId` do cancelamento automático: um por pedido, sem `:` (B70). */
export function idJobCancelamentoAutomatico(pedidoId: string): string {
  return `aceite-${pedidoId}`;
}

/** Filas do WhatsApp (etapa 4, seção 11.26 do ARQUITETURA.md). */
export const FILA_CONEXOES_WHATSAPP = 'conexoes-whatsapp';
export const FILA_ENVIO_WHATSAPP = 'envio-whatsapp';

/** A varredura das conexões do WhatsApp roda a cada 5 minutos (seção 11.23; suposição da seção 12.1). */
export const INTERVALO_VARREDURA_WHATSAPP_MS = 5 * 60_000;

export const JOBS_CONEXOES_WHATSAPP = {
  atualizarConexao: 'atualizar-conexao',
  qrCode: 'qr-code',
  varrerConexoes: 'varrer-conexoes',
} as const;

export const JOBS_ENVIO_WHATSAPP = {
  mensagemStatus: 'mensagem-status',
  mensagemEntregador: 'mensagem-entregador',
  mensagemEntregadorCancelamento: 'mensagem-entregador-cancelamento',
} as const;

/** Filas das assinaturas do SaaS (etapa 6, seção 11.41 do ARQUITETURA.md). */
export const FILA_VENCIMENTO_ASSINATURAS = 'vencimento-assinaturas';
export const FILA_WEBHOOKS_ASSINATURA = 'webhooks-assinatura';

/** Notificação do Mercado Pago da conta do SaaS: 5 tentativas, a partir de 10 s (OPCOES_PADRAO_JOB). */
export const JOBS_WEBHOOKS_ASSINATURA = {
  notificacaoAssinatura: 'notificacao-assinatura',
} as const;

export const JOBS_VENCIMENTO_ASSINATURAS = {
  varrerAssinaturas: 'varrer-assinaturas',
} as const;

/**
 * Dados do job `aviso-assinatura` (seção 11.41): o `tenantId`, o tipo e as datas em ISO 8601, sem o
 * e-mail do lojista, que o consumidor lê na hora (RNF13).
 */
export interface DadosJobAvisoAssinatura {
  readonly tenantId: string;
  readonly tipo: 'teste_vencido' | 'mensalidade_nao_paga';
  readonly vencimentoEm: string;
  readonly bloqueioEm: string;
}

/** `jobId` do aviso de vencimento: um por loja e vencimento, sem `:` (seção 11.37). */
export function idJobAvisoAssinatura(
  tenantId: string,
  vencimentoEm: Date,
): string {
  return `aviso-assinatura-${tenantId}-${vencimentoEm.getTime()}`;
}

/** A varredura das assinaturas roda a cada 15 minutos (seção 11.37; suposição da seção 12.1). */
export const INTERVALO_VARREDURA_ASSINATURAS_MS = 15 * 60_000;

/** `jobId` do job de expiração: um por pagamento, sem `:` (seção 11.20). */
export function idJobExpiracao(pagamentoId: string): string {
  return `expirar-${pagamentoId}`;
}

/** `jobId` do job de estorno: um por pagamento, sem `:` (seção 11.20). */
export function idJobEstorno(pagamentoId: string): string {
  return `estornar-${pagamentoId}`;
}

/** `jobId` da reconsulta do pagamento: um por pagamento, sem `:` (seção 11.18, B29). */
export function idJobReconsulta(pagamentoId: string): string {
  return `reconsultar-${pagamentoId}`;
}

/** Espera até o instante; já passado, roda agora. */
export function atrasoAte(instante: Date, agora: Date): number {
  return Math.max(0, instante.getTime() - agora.getTime());
}

/**
 * Decide, no evento de falha do BullMQ, se o job esgotou as tentativas: `attemptsMade` já conta a
 * tentativa que acabou de falhar e `attempts` é o total permitido (seção 2.7 do back-end).
 */
export function ehUltimaTentativa(
  tentativasFeitas: number,
  tentativasPermitidas: number,
): boolean {
  return tentativasFeitas >= tentativasPermitidas;
}

/**
 * Todo job tem novas tentativas com intervalo crescente (RNF02): 5 tentativas, esperando
 * 10 s, 20 s, 40 s e 80 s entre elas. Os números são suposição (seção 12).
 */
export const OPCOES_PADRAO_JOB: DefaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: 1000,
};

/**
 * E-mails: as opções padrão, mas o job que falha de vez some do Redis em 1 hora. O padrão guarda
 * os 1000 últimos para sempre, e o job de e-mail carrega o token e o texto da mensagem (RNF09,
 * G3). Decisão técnica: 1 hora basta para ver a falha no log, e só esta fila muda.
 */
export const OPCOES_JOB_ENVIO_EMAIL: DefaultJobOptions = {
  ...OPCOES_PADRAO_JOB,
  removeOnFail: { age: 60 * 60 },
};

/** Expiração do PIX: 5 tentativas, a partir de 30 s (seção 11.20; suposição da seção 12.1). */
export const OPCOES_JOB_EXPIRACAO_PIX: DefaultJobOptions = {
  ...OPCOES_PADRAO_JOB,
  backoff: { type: 'exponential', delay: 30_000 },
};

/** Estorno do PIX: 6 tentativas, a partir de 1 min (seção 11.20; suposição da seção 12.1). */
export const OPCOES_JOB_ESTORNOS_PIX: DefaultJobOptions = {
  ...OPCOES_PADRAO_JOB,
  attempts: 6,
  backoff: { type: 'exponential', delay: 60_000 },
};

/** QR Code do WhatsApp: 3 tentativas, a partir de 1 s, sem permanecer no Redis (seção 11.26). */
export const OPCOES_JOB_QR_CODE_WHATSAPP: DefaultJobOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 1_000 },
  removeOnComplete: true,
  removeOnFail: true,
};

export interface VarreduraRepetida {
  readonly id: string;
  readonly intervaloMs: number;
  readonly nomeJob: string;
  readonly opcoes: DefaultJobOptions;
  readonly registro: Parameters<typeof registrarErro>[0];
  readonly assunto: string;
}

export type FilaVarredura = {
  upsertJobScheduler(
    id: string,
    repeticao: { every: number },
    modelo: { name: string; opts: DefaultJobOptions },
  ): Promise<unknown>;
};

/** Registra um job repetido sem travar a subida quando o Redis estiver fora do ar. */
export function agendarVarredura(
  fila: FilaVarredura,
  { id, intervaloMs, nomeJob, opcoes, registro, assunto }: VarreduraRepetida,
): void {
  fila
    .upsertJobScheduler(
      id,
      { every: intervaloMs },
      { name: nomeJob, opts: opcoes },
    )
    .catch((erro: Error) => {
      registrarErro(registro, `Falha ao agendar a varredura ${assunto}.`, erro);
    });
}

/** `jobId` da mensagem de status: um por pedido e status, sem `:` (seção 11.24). */
export function idJobMensagemStatus(pedidoId: string, status: string): string {
  return `status-${pedidoId}-${status}`;
}

/** `jobId` da mensagem ao entregador: um por pedido, sem `:` (seção 11.26). */
export function idJobMensagemEntregador(pedidoId: string): string {
  return `entregador-${pedidoId}`;
}

/** `jobId` do aviso de cancelamento ao entregador: um por pedido, sem `:` (RF28). */
export function idJobMensagemEntregadorCancelamento(pedidoId: string): string {
  return `entregador-cancelado-${pedidoId}`;
}

const VINTE_E_QUATRO_HORAS_S = 24 * 60 * 60;

/**
 * Mensagens do WhatsApp: 5 tentativas, a partir de 30 s; os concluídos ficam 24 horas no Redis
 * para o `jobId` continuar barrando a repetição (seção 11.26; suposição da seção 12.1).
 */
export const OPCOES_JOB_ENVIO_WHATSAPP: DefaultJobOptions = {
  ...OPCOES_PADRAO_JOB,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: { age: VINTE_E_QUATRO_HORAS_S },
};

/** Todas as filas, para a verificação de fila acumulada (seção 11.44). */
export const NOMES_FILAS: readonly string[] = [
  FILA_ENVIO_EMAIL,
  FILA_WEBHOOKS_PIX,
  FILA_EXPIRACAO_PIX,
  FILA_ESTORNOS_PIX,
  FILA_CANCELAMENTO_AUTOMATICO,
  FILA_CONEXOES_WHATSAPP,
  FILA_ENVIO_WHATSAPP,
  FILA_VENCIMENTO_ASSINATURAS,
  FILA_WEBHOOKS_ASSINATURA,
];
