import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../../../src/compartilhado/configuracao/configuracao.module';
import {
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
  FILA_WEBHOOKS_PIX,
} from '../../../../../../src/compartilhado/filas/filas';
import { FilasModule } from '../../../../../../src/compartilhado/filas/filas.module';
import { RELOGIO } from '../../../../../../src/compartilhado/tempo/relogio.porta';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { AgendadorPixBullmq } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/agendador-pix.bullmq';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const AGORA = new Date('2026-11-21T22:00:00.000Z');

describe('AgendadorPixBullmq (Redis de teste)', () => {
  let modulo: TestingModule;
  let agendador: AgendadorPixBullmq;
  let fila: Queue;
  let filaEstornos: Queue;
  let filaWebhooks: Queue;

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        FilasModule,
        BullModule.registerQueue(
          { name: FILA_EXPIRACAO_PIX },
          { name: FILA_ESTORNOS_PIX },
          { name: FILA_WEBHOOKS_PIX },
        ),
      ],
      providers: [
        { provide: RELOGIO, useValue: new RelogioFixo(AGORA) },
        AgendadorPixBullmq,
      ],
    }).compile();
    await modulo.init();
    agendador = modulo.get(AgendadorPixBullmq);
    fila = modulo.get(getQueueToken(FILA_EXPIRACAO_PIX));
    filaEstornos = modulo.get(getQueueToken(FILA_ESTORNOS_PIX));
    filaWebhooks = modulo.get(getQueueToken(FILA_WEBHOOKS_PIX));
  });

  beforeEach(async () => {
    await fila.obliterate({ force: true });
    await filaEstornos.obliterate({ force: true });
    await filaWebhooks.obliterate({ force: true });
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await filaEstornos.obliterate({ force: true });
    await filaWebhooks.obliterate({ force: true });
    await modulo.close();
  });

  it('seção 5.4: o job fica atrasado até a validade, com o jobId do pagamento, e repetir não duplica', async () => {
    const validade = new Date(AGORA.getTime() + 30 * 60_000);

    await agendador.agendarExpiracao(ANA, 'pag-1', validade, 7);
    await agendador.agendarExpiracao(ANA, 'pag-1', validade, 7);

    const job = await fila.getJob('expirar-pag-1');
    expect(job).toMatchObject({
      name: 'expirar-pagamento',
      data: { tenantId: ANA, pagamentoId: 'pag-1' },
      opts: expect.objectContaining({
        delay: 1_800_000,
        attempts: 5,
      }) as unknown,
    });
    expect(await fila.getDelayedCount()).toBe(1);
  });

  it('seção 11.20: o job de estorno com o jobId do pagamento, 6 tentativas, e repetir não duplica', async () => {
    await agendador.agendarEstorno(ANA, 'pag-1', 7);
    await agendador.agendarEstorno(ANA, 'pag-1', 7);

    const job = await filaEstornos.getJob('estornar-pag-1');
    expect(job).toMatchObject({
      name: 'estornar-pagamento',
      data: { tenantId: ANA, pagamentoId: 'pag-1' },
      opts: expect.objectContaining({
        attempts: 6,
        backoff: { type: 'exponential', delay: 60_000 },
      }) as unknown,
    });
    expect(await filaEstornos.count()).toBe(1);
    expect(await fila.count()).toBe(0);
  });

  it('RNF10: a reconsulta com o jobId do pagamento, e agendar duas vezes gera um job só', async () => {
    await agendador.agendarReconsulta(ANA, 'mercado_pago', '555', 'pag-1', 12);
    await agendador.agendarReconsulta(ANA, 'mercado_pago', '555', 'pag-1', 12);

    const job = await filaWebhooks.getJob('reconsultar-pag-1');
    expect(job).toMatchObject({
      name: 'notificacao-pagamento',
      data: { provedor: 'mercado_pago', idExterno: '555' },
      opts: expect.objectContaining({ attempts: 5 }) as unknown,
    });
    expect(await filaWebhooks.count()).toBe(1);
  });
});
