import type { JobsOptions } from 'bullmq';

import type { TenantId } from '../tenant/tenant-id';
import { registrarErro } from '../observabilidade/registrar-erro';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../tempo/com-tempo-limite';

/** O que a fila usa para receber um job. */
export interface FilaDeJobs {
  readonly name: string;
  add(nome: string, dados: object, opcoes: JobsOptions): Promise<unknown>;
}

/** O que vai para o log quando o agendamento falha (RNF13): o assunto, a loja e o número do pedido. */
export interface AlvoAgendamento {
  readonly descricao: string;
  readonly tenantId: TenantId;
  readonly numeroPedido: number;
}

/**
 * Adiciona o job depois da unidade de trabalho confirmada, com tempo limite de 1 s. Não lança e não
 * segura a resposta: Redis fora ou lento vira log de erro com a loja e o número do pedido (RNF02,
 * RNF13), e a varredura da fila cobre.
 */
export async function adicionarJob(
  registro: Parameters<typeof registrarErro>[0],
  fila: FilaDeJobs,
  nome: string,
  dados: object,
  opcoes: JobsOptions,
  alvo: AlvoAgendamento,
): Promise<void> {
  try {
    await comTempoLimite(fila.add(nome, dados, opcoes), TEMPO_LIMITE_CURTO_MS);
  } catch (erro) {
    registrarErro(registro, `Falha ao agendar ${alvo.descricao}.`, erro, {
      tenantId: alvo.tenantId,
      numeroPedido: alvo.numeroPedido,
      fila: fila.name,
      job: nome,
    });
  }
}
