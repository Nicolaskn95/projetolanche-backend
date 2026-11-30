import type { Job } from 'bullmq';

import { Alertador } from '../../../../src/compartilhado/observabilidade/alertador';
import { ligarAlertador } from '../../../../src/compartilhado/observabilidade/alertas-ativos';
import { ConsumidorWebhooksAssinatura } from '../../../../src/modulos/assinaturas/infraestrutura/entrada/consumidor-webhooks-assinatura';
import { ConsumidorWebhooksPix } from '../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-webhooks-pix';
import { ConsumidorConexoesWhatsapp } from '../../../../src/modulos/whatsapp/infraestrutura/entrada/consumidor-conexoes-whatsapp';
import { EnvioEmailFalso } from '../../../apoio/envio-email.falso';
import { RegistroFalso } from '../../../apoio/registro.falso';
import { RelogioFixo } from '../../../apoio/relogio.fixo';
import { Logger } from '@nestjs/common';

const job = (queueName: string, name: string, attemptsMade: number) =>
  ({ queueName, name, attemptsMade, opts: { attempts: 5 } }) as unknown as Job;

describe('consumidores de webhook: tentativas esgotadas alertam (RNF13, seção 11.44)', () => {
  let envio: EnvioEmailFalso;

  beforeEach(() => {
    envio = new EnvioEmailFalso();
    Logger.overrideLogger(new RegistroFalso());
    ligarAlertador(
      new Alertador(
        envio,
        { ler: () => Promise.resolve([]) },
        new RelogioFixo(),
        new Logger('Teste'),
        'alertas@exemplo.test',
      ),
    );
  });

  afterEach(() => {
    ligarAlertador(null);
    Logger.overrideLogger(['log']);
  });

  const casos: [
    string,
    () => { aoFalhar(j: Job, e: Error): void },
    string,
    string,
  ][] = [
    [
      'webhooks-pix',
      () => new ConsumidorWebhooksPix({} as never),
      'notificacao-pagamento',
      'webhooks-pix',
    ],
    [
      'webhooks-assinatura',
      () => new ConsumidorWebhooksAssinatura({} as never),
      'notificacao-assinatura',
      'webhooks-assinatura',
    ],
    [
      'conexoes-whatsapp',
      () =>
        new ConsumidorConexoesWhatsapp(
          {} as never,
          {} as never,
          {} as never,
          { upsertJobScheduler: () => Promise.resolve() } as never,
        ),
      'atualizar-conexao',
      'conexoes-whatsapp',
    ],
  ];

  it.each(casos)('%s', async (fila, criar, nomeJob) => {
    const consumidor = criar();
    consumidor.aoFalhar(job(fila, nomeJob, 4), new Error('x'));
    await new Promise((r) => setImmediate(r));
    expect(envio.enviadas).toHaveLength(0);
    consumidor.aoFalhar(job(fila, nomeJob, 5), new Error('x'));
    await new Promise((r) => setImmediate(r));
    expect(envio.enviadas).toHaveLength(1);
    expect(envio.enviadas[0]?.texto).toContain(`Fila: ${fila}`);
  });
});
