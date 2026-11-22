import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../../../src/compartilhado/configuracao/configuracao.module';
import { FILA_EXPIRACAO_PIX } from '../../../../../../src/compartilhado/filas/filas';
import { FilasModule } from '../../../../../../src/compartilhado/filas/filas.module';
import { ExpirarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import { VarrerPagamentosPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pagamentos-pix.caso-de-uso';
import { ConsumidorExpiracaoPix } from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-expiracao-pix';

describe('ConsumidorExpiracaoPix (Redis de teste; seção 11.18)', () => {
  let modulo: TestingModule;
  let fila: Queue;
  let varreduras: number;
  let expiracoes: [string, string][];

  beforeAll(async () => {
    varreduras = 0;
    expiracoes = [];
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        FilasModule,
        BullModule.registerQueue({ name: FILA_EXPIRACAO_PIX }),
      ],
      providers: [
        {
          provide: ExpirarPagamentoPix,
          useValue: {
            executar: (tenantId: string, pagamentoId: string) => {
              expiracoes.push([tenantId, pagamentoId]);
              return Promise.resolve({ tipo: 'sem_efeito' });
            },
          },
        },
        {
          provide: VarrerPagamentosPix,
          useValue: {
            executar: () => {
              varreduras += 1;
              return Promise.resolve({ expiracoes: 0, estornos: 0 });
            },
          },
        },
        ConsumidorExpiracaoPix,
      ],
    }).compile();
    fila = modulo.get(getQueueToken(FILA_EXPIRACAO_PIX));
    await fila.obliterate({ force: true });
    await modulo.init();
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await modulo.close();
  });

  it('ao subir, registra a varredura repetida a cada 5 minutos, uma só', async () => {
    const consumidor = modulo.get(ConsumidorExpiracaoPix);
    consumidor.onApplicationBootstrap();
    await new Promise((resolver) => setTimeout(resolver, 200));

    const agendas = await fila.getJobSchedulers();

    expect(agendas).toHaveLength(1);
    expect(agendas[0]).toMatchObject({
      key: 'varredura-pagamentos-pix',
      name: 'varrer-pagamentos',
      every: 300_000,
    });
  });

  it('processa o job de expiração do pagamento e a varredura pelo worker', async () => {
    await fila.add('expirar-pagamento', {
      tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      pagamentoId: 'pag-1',
    });
    await fila.add('varrer-pagamentos', {});

    await new Promise((resolver) => setTimeout(resolver, 1000));

    expect(expiracoes).toEqual([['aaaaaaaaaaaaaaaaaaaaaaaa', 'pag-1']]);
    expect(varreduras).toBeGreaterThanOrEqual(1);
  });
});
