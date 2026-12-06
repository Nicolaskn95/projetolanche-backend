import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { CancelarPorFaltaDeResposta } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-por-falta-de-resposta.caso-de-uso';
import type { VarrerPedidosNovos } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pedidos-novos.caso-de-uso';
import {
  ConsumidorCancelamentoAutomatico,
  type DadosCancelamentoAutomatico,
} from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-cancelamento-automatico';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const DADOS: DadosCancelamentoAutomatico = { tenantId: ANA, pedidoId: 'ped-1' };

describe('ConsumidorCancelamentoAutomatico (fila cancelamento-automatico, RF37)', () => {
  let registro: RegistroFalso;
  let cancelados: [string, string][];
  let varreduras: number;
  let falha: Error | null;
  let agendas: { id: string; repeticao: unknown; modelo: unknown }[];
  let agendar: () => Promise<unknown>;
  let consumidor: ConsumidorCancelamentoAutomatico;

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    cancelados = [];
    varreduras = 0;
    falha = null;
    agendas = [];
    agendar = () => Promise.resolve({});
    consumidor = new ConsumidorCancelamentoAutomatico(
      {
        executar: (tenantId: string, pedidoId: string) => {
          cancelados.push([tenantId, pedidoId]);
          return falha === null ? Promise.resolve() : Promise.reject(falha);
        },
      } as unknown as CancelarPorFaltaDeResposta,
      {
        executar: () => {
          varreduras += 1;
          return Promise.resolve();
        },
      } as unknown as VarrerPedidosNovos,
      {
        upsertJobScheduler: (
          id: string,
          repeticao: unknown,
          modelo: unknown,
        ) => {
          agendas.push({ id, repeticao, modelo });
          return agendar();
        },
      } as unknown as Queue,
    );
  });

  /** O worker do BullMQ só existe com o BullModule; o teste põe um no lugar dele. */
  function iniciar(): void {
    Object.defineProperty(consumidor, 'worker', {
      value: {
        waitUntilReady: () => Promise.resolve(),
        close: () => Promise.resolve(),
      },
    });
    consumidor.onApplicationBootstrap();
  }

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  const processar = (nome: string, data?: DadosCancelamentoAutomatico) =>
    consumidor.process({ name: nome, data } as Job<
      DadosCancelamentoAutomatico | undefined
    >);

  it('cancelar-por-falta-de-resposta: chama o caso de uso com a loja e o pedido do job', async () => {
    await processar('cancelar-por-falta-de-resposta', DADOS);

    expect(cancelados).toEqual([[ANA, 'ped-1']]);
    expect(varreduras).toBe(0);
  });

  it('varrer-pedidos-novos: roda a varredura, sem dados', async () => {
    await processar('varrer-pedidos-novos');

    expect(varreduras).toBe(1);
    expect(cancelados).toEqual([]);
  });

  it('job de outro nome: nada acontece', async () => {
    await processar('outro', DADOS);

    expect(varreduras).toBe(0);
    expect(cancelados).toEqual([]);
  });

  it('RNF02: a falha do caso de uso chega ao BullMQ, para o job ser repetido', async () => {
    falha = new Error('banco fora');

    await expect(
      processar('cancelar-por-falta-de-resposta', DADOS),
    ).rejects.toThrow('banco fora');
  });

  it('ao subir, registra a varredura a cada 1 minuto, com um identificador fixo e as tentativas padrão', () => {
    iniciar();

    expect(agendas).toEqual([
      {
        id: 'varredura-pedidos-novos',
        repeticao: { every: 60_000 },
        modelo: {
          name: 'varrer-pedidos-novos',
          opts: expect.objectContaining({
            attempts: 5,
            backoff: { type: 'exponential', delay: 10_000 },
          }) as unknown,
        },
      },
    ]);
  });

  it('Redis fora ao subir: a falha vira log de erro e a subida segue', async () => {
    agendar = () => Promise.reject(new Error('sem conexão'));

    iniciar();
    await new Promise((resolver) => setImmediate(resolver));

    expect(registro.erros).toEqual([
      expect.stringContaining(
        'Falha ao agendar a varredura dos pedidos novos com o prazo de aceite vencido.',
      ),
    ]);
  });
});
