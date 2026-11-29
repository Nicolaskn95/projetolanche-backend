import { getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../src/compartilhado/configuracao/configuracao.module';
import {
  CONFIGURACAO,
  lerConfiguracao,
} from '../../../../src/compartilhado/configuracao/configuracao';
import { ConsumidorEnvioEmail } from '../../../../src/compartilhado/email/consumidor-envio-email';
import { EmailModule } from '../../../../src/compartilhado/email/email.module';
import {
  MONTAGEM_EMAIL,
  montagemMensagemPronta,
} from '../../../../src/compartilhado/email/montagem-email.porta';
import { EnvioEmailSmtp } from '../../../../src/compartilhado/email/envio-email.smtp';
import {
  FILA_EMAIL,
  type FilaEmail,
} from '../../../../src/compartilhado/email/fila-email.porta';
import {
  FILA_ENVIO_EMAIL,
  JOBS_ENVIO_EMAIL,
} from '../../../../src/compartilhado/filas/filas';
import { FilasModule } from '../../../../src/compartilhado/filas/filas.module';
import {
  apagarEmailsPara,
  emailsPara,
  esperarEmailPara,
} from '../../../apoio/mailpit';

const configuracao = lerConfiguracao(process.env);

describe('EnvioEmailSmtp (Mailpit do docker-compose)', () => {
  const para = 'smtp-direto@exemplo.com';
  const envio = new EnvioEmailSmtp(
    configuracao.smtp,
    configuracao.emailRemetente,
  );

  beforeEach(() => apagarEmailsPara(para));

  afterAll(() => envio.onApplicationShutdown());

  it('entrega o e-mail em texto, com o remetente da configuração', async () => {
    await envio.enviar({ para, assunto: 'Olá, Ana', texto: 'Corpo em texto.' });

    const recebidos = await emailsPara(para);
    expect(recebidos).toHaveLength(1);
    expect(recebidos[0]).toMatchObject({
      de: configuracao.emailRemetente,
      para: [para],
      assunto: 'Olá, Ana',
    });
    expect(recebidos[0].texto).toContain('Corpo em texto.');
  });

  it('lança quando o servidor SMTP não responde, para o job tentar de novo', async () => {
    const semServidor = new EnvioEmailSmtp(
      { ...configuracao.smtp, porta: 1 },
      configuracao.emailRemetente,
    );

    await expect(
      semServidor.enviar({ para, assunto: 'x', texto: 'x' }),
    ).rejects.toThrow();
    semServidor.onApplicationShutdown();
  });
});

describe('fila envio-email (Redis e Mailpit de teste)', () => {
  const para = 'fila-email@exemplo.com';
  let modulo: TestingModule;
  let fila: FilaEmail;
  let filaBullmq: Queue;

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [ConfiguracaoModule, FilasModule, EmailModule],
      providers: [
        ConsumidorEnvioEmail,
        { provide: MONTAGEM_EMAIL, useValue: montagemMensagemPronta },
      ],
    })
      .overrideProvider(CONFIGURACAO)
      .useValue(configuracao)
      .compile();
    await modulo.init();
    fila = modulo.get(FILA_EMAIL);
    filaBullmq = modulo.get(getQueueToken(FILA_ENVIO_EMAIL));
  });

  beforeEach(() => apagarEmailsPara(para));

  afterAll(async () => {
    await modulo.close();
  });

  it('o job enfileirado chega ao Mailpit pelo consumidor', async () => {
    await fila.enfileirar(JOBS_ENVIO_EMAIL.redefinicaoSenha, {
      tenantId: null,
      mensagem: { para, assunto: 'Pela fila', texto: 'Enviado pelo job.' },
    });

    const recebido = await esperarEmailPara(para);
    expect(recebido.assunto).toBe('Pela fila');
    expect(recebido.texto).toContain('Enviado pelo job.');
  });

  it('todo job sai com novas tentativas de intervalo crescente (RNF02)', async () => {
    await filaBullmq.pause();
    try {
      await fila.enfileirar(JOBS_ENVIO_EMAIL.redefinicaoSenha, {
        tenantId: null,
        mensagem: { para, assunto: 'Pausado', texto: 'x' },
      });
      const [job] = await filaBullmq.getJobs(['waiting']);

      expect(job.name).toBe('redefinicao-senha');
      expect(job.opts.attempts).toBeGreaterThan(1);
      expect(job.opts.backoff).toEqual({ type: 'exponential', delay: 10_000 });
      await job.remove();
    } finally {
      await filaBullmq.resume();
    }
  });
});
