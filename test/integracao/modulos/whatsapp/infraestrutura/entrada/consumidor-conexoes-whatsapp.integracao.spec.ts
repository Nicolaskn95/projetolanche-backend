import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../../../src/compartilhado/configuracao/configuracao.module';
import { FILA_CONEXOES_WHATSAPP } from '../../../../../../src/compartilhado/filas/filas';
import { FilasModule } from '../../../../../../src/compartilhado/filas/filas.module';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { AtualizarConexaoWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/atualizar-conexao-whatsapp.caso-de-uso';
import { NotificarQrCodeWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/notificar-qr-code-whatsapp.caso-de-uso';
import { VarrerConexoesWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/varrer-conexoes-whatsapp.caso-de-uso';
import { FILA_CONEXOES_WHATSAPP_PORTA } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/fila-conexoes-whatsapp.porta';
import { Indisponivel } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ConsumidorConexoesWhatsapp } from '../../../../../../src/modulos/whatsapp/infraestrutura/entrada/consumidor-conexoes-whatsapp';
import { FilaConexoesWhatsappBullmq } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/fila-conexoes-whatsapp.bullmq';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

describe('ConsumidorConexoesWhatsapp e FilaConexoesWhatsappBullmq (Redis de teste; seções 11.23 e 11.26)', () => {
  let modulo: TestingModule;
  let fila: Queue;
  let produtor: FilaConexoesWhatsappBullmq;
  let varreduras: number;
  let atualizacoes: string[];
  let qrs: [string, string][];
  let falhasRestantesAtualizacao: number;
  let falharQrCode: boolean;

  async function esperar(
    condicao: () => Promise<boolean> | boolean,
  ): Promise<void> {
    const limite = Date.now() + 5000;
    while (!(await condicao())) {
      if (Date.now() > limite) throw new Error('A condição não veio a tempo.');
      await new Promise((resolver) => setTimeout(resolver, 40));
    }
  }

  beforeAll(async () => {
    varreduras = 0;
    atualizacoes = [];
    qrs = [];
    falhasRestantesAtualizacao = 0;
    falharQrCode = false;
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        FilasModule,
        BullModule.registerQueue({ name: FILA_CONEXOES_WHATSAPP }),
      ],
      providers: [
        {
          provide: FILA_CONEXOES_WHATSAPP_PORTA,
          useClass: FilaConexoesWhatsappBullmq,
        },
        {
          provide: AtualizarConexaoWhatsapp,
          useValue: {
            executar: (tenantId: string) => {
              atualizacoes.push(tenantId);
              if (falhasRestantesAtualizacao > 0) {
                falhasRestantesAtualizacao -= 1;
                return Promise.reject(new Indisponivel());
              }
              return Promise.resolve();
            },
          },
        },
        {
          provide: NotificarQrCodeWhatsapp,
          useValue: {
            executar: (tenantId: string, codigoQr: string) => {
              qrs.push([tenantId, codigoQr]);
              if (falharQrCode) return Promise.reject(new Error('falha qr'));
              return Promise.resolve();
            },
          },
        },
        {
          provide: VarrerConexoesWhatsapp,
          useValue: {
            executar: () => {
              varreduras += 1;
              return Promise.resolve(0);
            },
          },
        },
        ConsumidorConexoesWhatsapp,
      ],
    }).compile();
    fila = modulo.get(getQueueToken(FILA_CONEXOES_WHATSAPP));
    produtor = modulo.get(FILA_CONEXOES_WHATSAPP_PORTA);
    await fila.obliterate({ force: true });
    await modulo.init();
  });

  beforeEach(async () => {
    varreduras = 0;
    atualizacoes = [];
    qrs = [];
    falhasRestantesAtualizacao = 0;
    falharQrCode = false;
    await fila.obliterate({ force: true });
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await modulo.close();
  });

  it('ao subir, registra a varredura repetida a cada 5 minutos, uma só', async () => {
    const consumidor = modulo.get(ConsumidorConexoesWhatsapp);
    consumidor.onApplicationBootstrap();
    await new Promise((resolver) => setTimeout(resolver, 200));

    const agendas = await fila.getJobSchedulers();

    expect(agendas).toHaveLength(1);
    expect(agendas[0]).toMatchObject({
      key: 'varredura-conexoes-whatsapp',
      name: 'varrer-conexoes',
      every: 300_000,
    });
  });

  it('processa atualizar-conexao, qr-code e varrer-conexoes e não deixa o QR Code no Redis', async () => {
    await produtor.enfileirarAtualizarConexao(ANA);
    await produtor.enfileirarQrCode(ANA, '2@qr-temporario-nao-persistir');
    await fila.add('varrer-conexoes', {});

    await esperar(
      () => atualizacoes.length === 1 && qrs.length === 1 && varreduras >= 1,
    );

    expect(atualizacoes).toEqual([ANA]);
    expect(qrs).toEqual([[ANA, '2@qr-temporario-nao-persistir']]);
    expect(
      await fila.getJobs([
        'completed',
        'failed',
        'waiting',
        'active',
        'delayed',
      ]),
    ).toEqual([]);
  });

  it('qr-code que falha 3 vezes é removido do Redis (removeOnFail)', async () => {
    falharQrCode = true;
    await fila.add(
      'qr-code',
      { tenantId: ANA, codigoQr: '2@qr-que-falha' },
      {
        attempts: 3,
        backoff: { type: 'fixed', delay: 50 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );

    await esperar(() => qrs.length === 3);
    await esperar(
      async () =>
        (
          await fila.getJobs([
            'completed',
            'failed',
            'waiting',
            'active',
            'delayed',
          ])
        ).length === 0,
    );
  });

  it('Indisponivel: job atualizar-conexao falha e é repetido até responder', async () => {
    falhasRestantesAtualizacao = 2;
    await fila.add(
      'atualizar-conexao',
      { tenantId: ANA },
      {
        attempts: 5,
        backoff: { type: 'fixed', delay: 50 },
        removeOnComplete: true,
      },
    );

    await esperar(() => atualizacoes.length === 3);
    await esperar(
      async () =>
        (await fila.getJobs(['waiting', 'active', 'delayed', 'failed']))
          .length === 0,
    );
  });
});
