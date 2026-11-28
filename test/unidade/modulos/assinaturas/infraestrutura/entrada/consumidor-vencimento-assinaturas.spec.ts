import type { Job, Queue } from 'bullmq';

import type { VarrerAssinaturas } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';
import { ConsumidorVencimentoAssinaturas } from '../../../../../../src/modulos/assinaturas/infraestrutura/entrada/consumidor-vencimento-assinaturas';

describe('ConsumidorVencimentoAssinaturas (fila vencimento-assinaturas, seção 11.37)', () => {
  let varreduras: number;
  let agendas: { id: string; repeticao: unknown; modelo: unknown }[];
  let consumidor: ConsumidorVencimentoAssinaturas;

  beforeEach(() => {
    varreduras = 0;
    agendas = [];
    consumidor = new ConsumidorVencimentoAssinaturas(
      {
        executar: () => {
          varreduras += 1;
          return Promise.resolve(0);
        },
      } as unknown as VarrerAssinaturas,
      {
        upsertJobScheduler: (
          id: string,
          repeticao: unknown,
          modelo: unknown,
        ) => {
          agendas.push({ id, repeticao, modelo });
          return Promise.resolve({});
        },
      } as unknown as Queue,
    );
  });

  it('varrer-assinaturas: roda a varredura', async () => {
    await consumidor.process({ name: 'varrer-assinaturas' } as Job);

    expect(varreduras).toBe(1);
  });

  it('job de outro nome não roda a varredura', async () => {
    await consumidor.process({ name: 'outro' } as Job);

    expect(varreduras).toBe(0);
  });

  it('ao subir, agenda o job repetido a cada 15 minutos, com um identificador fixo', () => {
    Object.defineProperty(consumidor, 'worker', { value: {} });
    consumidor.onApplicationBootstrap();

    expect(agendas).toEqual([
      {
        id: 'varredura-assinaturas',
        repeticao: { every: 15 * 60_000 },
        modelo: expect.objectContaining({
          name: 'varrer-assinaturas',
        }) as unknown,
      },
    ]);
  });
});
