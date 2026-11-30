/** Regras puras dos alertas de fila e de webhook (seção 11.44; RNF13, RNF09). */

/** A API confere as filas a cada minuto (suposição da seção 11.44). */
export const INTERVALO_VERIFICACAO_FILAS_MS = 60_000;
/** Um job esperando há mais de 5 minutos acusa fila acumulada. */
export const LIMITE_ESPERA_JOB_MS = 5 * 60_000;
/** Mais de 100 jobs esperando acusa fila acumulada. */
export const LIMITE_JOBS_ESPERANDO = 100;
/** 5 recusas de assinatura ou token inválido na janela acusam webhook com falha. */
export const LIMITE_RECUSAS_WEBHOOK = 5;
export const JANELA_RECUSAS_WEBHOOK_MS = 10 * 60_000;
/** No máximo um alerta por chave a cada 30 minutos. */
export const SUPRESSAO_ALERTA_MS = 30 * 60_000;

/** O que a verificação lê de uma fila: jobs em espera (os `delayed` não entram) e desde quando o mais antigo espera. */
export interface LeituraFila {
  readonly fila: string;
  readonly esperando: number;
  readonly esperaDesde: Date | null;
}

export function filaAcumulada(leitura: LeituraFila, agora: Date): boolean {
  if (leitura.esperando > LIMITE_JOBS_ESPERANDO) return true;
  return (
    leitura.esperaDesde !== null &&
    agora.getTime() - leitura.esperaDesde.getTime() > LIMITE_ESPERA_JOB_MS
  );
}

export function recusasPassaramDoLimite(
  recusas: readonly Date[],
  agora: Date,
): boolean {
  return (
    recusas.filter(
      (recusa) =>
        agora.getTime() - recusa.getTime() <= JANELA_RECUSAS_WEBHOOK_MS,
    ).length >= LIMITE_RECUSAS_WEBHOOK
  );
}

export function alertaSuprimido(
  ultimoEnvio: Date | undefined,
  agora: Date,
): boolean {
  return (
    ultimoEnvio !== undefined &&
    agora.getTime() - ultimoEnvio.getTime() < SUPRESSAO_ALERTA_MS
  );
}

/** Dados do alerta: só o que o RNF09 e o RNF13 permitem no e-mail. */
export interface Alerta {
  readonly chave: string;
  readonly problema: string;
  readonly fila?: string;
  readonly quantidade?: number;
  readonly tenantId?: string;
  readonly numeroPedido?: number;
}

export function montarEmailAlerta(
  alerta: Alerta,
  agora: Date,
): { assunto: string; texto: string } {
  const linhas = [`Problema: ${alerta.problema}`];
  if (alerta.fila !== undefined) linhas.push(`Fila: ${alerta.fila}`);
  if (alerta.quantidade !== undefined) {
    linhas.push(`Quantidade: ${alerta.quantidade}`);
  }
  linhas.push(`Instante: ${agora.toISOString()}`);
  if (alerta.tenantId !== undefined)
    linhas.push(`tenantId: ${alerta.tenantId}`);
  if (alerta.numeroPedido !== undefined) {
    linhas.push(`Pedido: ${alerta.numeroPedido}`);
  }
  return { assunto: `[Alerta] ${alerta.problema}`, texto: linhas.join('\n') };
}
