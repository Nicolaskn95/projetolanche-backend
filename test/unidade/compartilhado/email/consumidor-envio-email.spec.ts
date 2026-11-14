import type { Job } from 'bullmq';

import { ConsumidorEnvioEmail } from '../../../../src/compartilhado/email/consumidor-envio-email';
import type { DadosJobEmail } from '../../../../src/compartilhado/email/fila-email.porta';
import { EnvioEmailFalso } from '../../../apoio/envio-email.falso';

const mensagem = {
  para: 'ana@exemplo.com',
  assunto: 'Assunto',
  texto: 'Corpo do e-mail',
};

function job(dados: DadosJobEmail): Job<DadosJobEmail> {
  return { data: dados } as Job<DadosJobEmail>;
}

describe('ConsumidorEnvioEmail', () => {
  it('envia a mensagem que veio no job', async () => {
    const envio = new EnvioEmailFalso();

    await new ConsumidorEnvioEmail(envio).process(
      job({ tenantId: null, mensagem }),
    );

    expect(envio.enviadas).toEqual([mensagem]);
  });

  it('deixa a falha de envio chegar ao BullMQ, para o job ser tentado de novo', async () => {
    const envio = new EnvioEmailFalso();
    envio.falhar = true;

    await expect(
      new ConsumidorEnvioEmail(envio).process(
        job({ tenantId: null, mensagem }),
      ),
    ).rejects.toThrow('SMTP fora do ar');
  });
});
