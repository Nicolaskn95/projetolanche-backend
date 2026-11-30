import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { NOMES_FILAS } from '../filas/filas';
import type { LeitorFilas } from './alertador';
import type { LeituraFila } from './regras-alertas';

/** O que a leitura usa de uma `Queue` do BullMQ. */
export interface FilaLegivel {
  readonly name: string;
  getWaitingCount(): Promise<number>;
  getJobs(
    tipos: 'wait'[],
    inicio: number,
    fim: number,
    ascendente: boolean,
  ): Promise<{ timestamp: number; delay?: number }[]>;
  close(): Promise<void>;
}

/** Desde quando o job espera: o `delayed` promovido espera a partir do fim do atraso, não da criação. */
function esperaDesdeDe({
  timestamp,
  delay = 0,
}: {
  timestamp: number;
  delay?: number;
}): Date {
  return new Date(timestamp + delay);
}

/** Lê as filas do BullMQ. Só jobs em espera (`wait`); os `delayed` não contam. */
export class LeitorFilasBullmq implements LeitorFilas {
  constructor(private readonly filas: readonly FilaLegivel[]) {}

  ler(): Promise<LeituraFila[]> {
    return Promise.all(this.filas.map((fila) => this.lerFila(fila)));
  }

  private async lerFila(fila: FilaLegivel): Promise<LeituraFila> {
    const esperando = await fila.getWaitingCount();
    const [maisAntigo] = await fila.getJobs(['wait'], 0, 0, true);
    return {
      fila: fila.name,
      esperando,
      esperaDesde: maisAntigo ? esperaDesdeDe(maisAntigo) : null,
    };
  }

  async fechar(): Promise<void> {
    await Promise.all(this.filas.map((fila) => fila.close()));
  }
}

/** Uma `Queue` de cada fila, pela conexão compartilhada. */
export function criarLeitorFilasBullmq(conexao: Redis): LeitorFilasBullmq {
  return new LeitorFilasBullmq(
    NOMES_FILAS.map((nome) => {
      const fila = new Queue(nome, { connection: conexao });
      // Redis fora: a falha aparece na leitura (alerta "filas ilegíveis"), não como evento sem ouvinte.
      fila.on('error', () => undefined);
      return fila;
    }),
  );
}
