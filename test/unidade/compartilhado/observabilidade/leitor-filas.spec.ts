import {
  LeitorFilasBullmq,
  type FilaLegivel,
} from '../../../../src/compartilhado/observabilidade/leitor-filas.bullmq';

function fila(
  name: string,
  esperando: number,
  jobs: { timestamp: number; delay?: number }[],
  fechadas: string[] = [],
): FilaLegivel {
  return {
    name,
    getWaitingCount: () => Promise.resolve(esperando),
    getJobs: (tipos, inicio, fim, ascendente) => {
      expect([tipos, inicio, fim, ascendente]).toEqual([['wait'], 0, 0, true]);
      return Promise.resolve(jobs);
    },
    close: () => {
      fechadas.push(name);
      return Promise.resolve();
    },
  };
}

describe('LeitorFilasBullmq', () => {
  it('lê quantos esperam e desde quando o mais antigo espera', async () => {
    const leitor = new LeitorFilasBullmq([
      fila('a', 3, [{ timestamp: 1000 }]),
      fila('b', 0, []),
    ]);
    expect(await leitor.ler()).toEqual([
      { fila: 'a', esperando: 3, esperaDesde: new Date(1000) },
      { fila: 'b', esperando: 0, esperaDesde: null },
    ]);
  });

  it('job `delayed` promovido espera a partir do fim do atraso', async () => {
    const leitor = new LeitorFilasBullmq([
      fila('a', 1, [{ timestamp: 1000, delay: 500 }]),
    ]);
    expect((await leitor.ler())[0]?.esperaDesde).toEqual(new Date(1500));
  });

  it('fecha todas as filas', async () => {
    const fechadas: string[] = [];
    await new LeitorFilasBullmq([
      fila('a', 0, [], fechadas),
      fila('b', 0, [], fechadas),
    ]).fechar();
    expect(fechadas).toEqual(['a', 'b']);
  });
});
