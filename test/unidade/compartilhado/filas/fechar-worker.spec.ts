import { fecharWorker } from '../../../../src/compartilhado/filas/fechar-worker';

class WorkerFalso {
  fechamentos: boolean[] = [];

  constructor(private readonly pronto: Promise<unknown>) {}

  waitUntilReady(): Promise<unknown> {
    return this.pronto;
  }

  close(forcar: boolean): Promise<void> {
    this.fechamentos.push(forcar);
    return Promise.resolve();
  }
}

describe('fecharWorker', () => {
  it('com o Redis acessível, fecha esperando os jobs em andamento', async () => {
    const worker = new WorkerFalso(Promise.resolve());

    await fecharWorker(worker, 50);

    expect(worker.fechamentos).toEqual([false]);
  });

  it('com o Redis fora do ar, fecha à força em vez de travar o desligamento', async () => {
    const worker = new WorkerFalso(new Promise(() => undefined));

    await fecharWorker(worker, 10);

    expect(worker.fechamentos).toEqual([true]);
  });

  it('sem worker iniciado, não há o que fechar', async () => {
    await expect(fecharWorker(undefined, 10)).resolves.toBeUndefined();
  });
});
