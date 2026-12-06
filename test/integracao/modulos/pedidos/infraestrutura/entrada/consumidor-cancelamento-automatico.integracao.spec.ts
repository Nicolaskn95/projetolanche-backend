import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../../../src/compartilhado/configuracao/configuracao.module';
import { FILA_CANCELAMENTO_AUTOMATICO } from '../../../../../../src/compartilhado/filas/filas';
import { FilasModule } from '../../../../../../src/compartilhado/filas/filas.module';
import { RELOGIO } from '../../../../../../src/compartilhado/tempo/relogio.porta';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { CancelarPorFaltaDeResposta } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-por-falta-de-resposta.caso-de-uso';
import { VarrerPedidosNovos } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pedidos-novos.caso-de-uso';
import { ConsumidorCancelamentoAutomatico } from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-cancelamento-automatico';
import { AgendadorCancelamentoBullmq } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/agendador-cancelamento.bullmq';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const AGORA = new Date('2026-11-20T22:00:00.000Z');

describe('ConsumidorCancelamentoAutomatico e AgendadorCancelamentoBullmq (Redis de teste; RF37)', () => {
  let modulo: TestingModule;
  let fila: Queue;
  let varreduras: number;
  let cancelados: [string, string][];

  beforeAll(async () => {
    varreduras = 0;
    cancelados = [];
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        FilasModule,
        BullModule.registerQueue({ name: FILA_CANCELAMENTO_AUTOMATICO }),
      ],
      providers: [
        { provide: RELOGIO, useValue: new RelogioFixo(AGORA) },
        AgendadorCancelamentoBullmq,
        {
          provide: CancelarPorFaltaDeResposta,
          useValue: {
            executar: (tenantId: string, pedidoId: string) => {
              cancelados.push([tenantId, pedidoId]);
              return Promise.resolve();
            },
          },
        },
        {
          provide: VarrerPedidosNovos,
          useValue: {
            executar: () => {
              varreduras += 1;
              return Promise.resolve();
            },
          },
        },
        ConsumidorCancelamentoAutomatico,
      ],
    }).compile();
    fila = modulo.get(getQueueToken(FILA_CANCELAMENTO_AUTOMATICO));
    await fila.obliterate({ force: true });
    await modulo.init();
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await modulo.close();
  });

  it('ao subir, registra a varredura repetida a cada 1 minuto, uma só', async () => {
    modulo.get(ConsumidorCancelamentoAutomatico).onApplicationBootstrap();
    await new Promise((resolver) => setTimeout(resolver, 200));

    const agendas = await fila.getJobSchedulers();

    expect(agendas).toHaveLength(1);
    expect(agendas[0]).toMatchObject({
      key: 'varredura-pedidos-novos',
      name: 'varrer-pedidos-novos',
      every: 60_000,
    });
  });

  it('RNF10: o mesmo pedido agendado duas vezes vira um só job, atrasado até o limite', async () => {
    const agendador = modulo.get(AgendadorCancelamentoBullmq);
    const limite = new Date(AGORA.getTime() + 15 * 60_000);

    await agendador.agendarCancelamento(ANA, 'ped-futuro', limite, 3);
    await agendador.agendarCancelamento(ANA, 'ped-futuro', limite, 3);

    const atrasados = await fila.getDelayed();
    const doPedido = atrasados.filter((j) => j.id === 'aceite-ped-futuro');
    expect(doPedido).toHaveLength(1);
    expect(doPedido[0]).toMatchObject({
      name: 'cancelar-por-falta-de-resposta',
      data: { tenantId: ANA, pedidoId: 'ped-futuro' },
      delay: 900_000,
    });
  });

  it('o limite vencido roda logo: o worker chama o caso de uso com a loja e o pedido do job', async () => {
    await modulo
      .get(AgendadorCancelamentoBullmq)
      .agendarCancelamento(ANA, 'ped-1', AGORA, 4);
    await fila.add('varrer-pedidos-novos', {});

    await new Promise((resolver) => setTimeout(resolver, 1000));

    expect(cancelados).toEqual([[ANA, 'ped-1']]);
    expect(varreduras).toBeGreaterThanOrEqual(1);
  });
});
