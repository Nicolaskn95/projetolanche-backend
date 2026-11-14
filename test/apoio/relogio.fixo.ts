import type { Relogio } from '../../src/compartilhado/tempo/relogio.porta';

/** Relógio parado em um instante escolhido pelo teste. */
export class RelogioFixo implements Relogio {
  constructor(private instante: Date = new Date('2026-11-14T22:30:00.000Z')) {}

  agora(): Date {
    return new Date(this.instante.getTime());
  }
}
