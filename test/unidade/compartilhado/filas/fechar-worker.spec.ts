import { fecharWorker } from '../../../../src/compartilhado/filas/fechar-worker';

class WorkerFalso {
  fechamentos: boolean[] = [];

  waitUntilReady(): Promise<unknown> {
    return this.pronto;
  }

  constructor(
    private readonly pronto: Promise<unknown>,
    private readonly jobTravado = false,
  ) {}

  close(forcar: boolean): Promise<void> {
    this.fechamentos.push(forcar);
    if (this.jobTravado && !forcar) return new Promise(() => undefined);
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

  it('job que passa do limite de espera: fecha à força e o job volta à fila', async () => {
    const worker = new WorkerFalso(Promise.resolve(), true);

    await fecharWorker(worker, 50, 20);

    expect(worker.fechamentos).toEqual([false, true]);
  });

  it('sem worker iniciado, não há o que fechar', async () => {
    await expect(fecharWorker(undefined, 10)).resolves.toBeUndefined();
  });
});
