import type {
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';

import { type Alertador } from './alertador';
import { ligarAlertador } from './alertas-ativos';

/** Temporizador no processo da API (não é job do BullMQ: o Redis pode ser o problema). */
export class ServicoAlertas
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private temporizador: NodeJS.Timeout | undefined;
  private emAndamento = false;

  constructor(
    private readonly alertador: Alertador,
    private readonly intervaloMs: number,
    private readonly fecharLeitor: () => Promise<void>,
  ) {}

  onApplicationBootstrap(): void {
    ligarAlertador(this.alertador);
    this.temporizador = setInterval(
      () => void this.verificar(),
      this.intervaloMs,
    );
    this.temporizador.unref();
  }

  /** Uma verificação por vez: a anterior ainda rodando faz a seguinte esperar. */
  async verificar(): Promise<void> {
    if (this.emAndamento) return;
    this.emAndamento = true;
    try {
      await this.alertador.verificarFilas();
    } finally {
      this.emAndamento = false;
    }
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.temporizador);
    ligarAlertador(null);
    await this.fecharLeitor().catch(() => undefined);
  }
}
