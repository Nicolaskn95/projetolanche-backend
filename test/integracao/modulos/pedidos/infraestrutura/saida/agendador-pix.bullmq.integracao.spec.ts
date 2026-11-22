import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../../../src/compartilhado/configuracao/configuracao.module';
import { FILA_EXPIRACAO_PIX } from '../../../../../../src/compartilhado/filas/filas';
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

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        FilasModule,
        BullModule.registerQueue({ name: FILA_EXPIRACAO_PIX }),
      ],
      providers: [
        { provide: RELOGIO, useValue: new RelogioFixo(AGORA) },
        AgendadorPixBullmq,
      ],
    }).compile();
    await modulo.init();
    agendador = modulo.get(AgendadorPixBullmq);
    fila = modulo.get(getQueueToken(FILA_EXPIRACAO_PIX));
  });

  beforeEach(async () => {
    await fila.obliterate({ force: true });
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await modulo.close();
  });

  it('seção 5.4: o job fica atrasado até a validade, com o jobId do pagamento, e repetir não duplica', async () => {
    const validade = new Date(AGORA.getTime() + 15 * 60_000);

    await agendador.agendarExpiracao(ANA, 'pag-1', validade, 7);
    await agendador.agendarExpiracao(ANA, 'pag-1', validade, 7);

    const job = await fila.getJob('expirar-pag-1');
    expect(job).toMatchObject({
      name: 'expirar-pagamento',
      data: { tenantId: ANA, pagamentoId: 'pag-1' },
      opts: expect.objectContaining({ delay: 900_000, attempts: 5 }) as unknown,
    });
    expect(await fila.getDelayedCount()).toBe(1);
  });
});
