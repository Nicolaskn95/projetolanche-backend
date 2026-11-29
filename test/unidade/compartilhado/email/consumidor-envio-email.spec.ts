import type { Job } from 'bullmq';

import { ConsumidorEnvioEmail } from '../../../../src/compartilhado/email/consumidor-envio-email';
import type { DadosJobEmail } from '../../../../src/compartilhado/email/fila-email.porta';
import {
  montagemMensagemPronta,
  type MontagemEmail,
} from '../../../../src/compartilhado/email/montagem-email.porta';
import { EnvioEmailFalso } from '../../../apoio/envio-email.falso';

const mensagem = {
  para: 'ana@exemplo.com',
  assunto: 'Assunto',
  texto: 'Corpo do e-mail',
};

function job(dados: unknown, name = 'redefinicao-senha'): Job {
  return { name, data: dados } as Job;
}

describe('ConsumidorEnvioEmail', () => {
  it('envia a mensagem que veio no job', async () => {
    const envio = new EnvioEmailFalso();

    await new ConsumidorEnvioEmail(envio, montagemMensagemPronta).process(
      job({ tenantId: null, mensagem } satisfies DadosJobEmail),
    );

    expect(envio.enviadas).toEqual([mensagem]);
  });

  it('deixa a falha de envio chegar ao BullMQ, para o job ser tentado de novo', async () => {
    const envio = new EnvioEmailFalso();
    envio.falhar = true;

    await expect(
      new ConsumidorEnvioEmail(envio, montagemMensagemPronta).process(
        job({ tenantId: null, mensagem } satisfies DadosJobEmail),
      ),
    ).rejects.toThrow('SMTP fora do ar');
  });

  it('monta a mensagem pelo nome e pelos dados do job', async () => {
    const envio = new EnvioEmailFalso();
    const montados: unknown[] = [];
    const montagem: MontagemEmail = {
      montar: (nomeJob, dados) => {
        montados.push({ nomeJob, dados });
        return Promise.resolve(mensagem);
      },
    };

    await new ConsumidorEnvioEmail(envio, montagem).process(
      job({ tenantId: 'x' }, 'aviso-assinatura'),
    );

    expect(montados).toEqual([
      { nomeJob: 'aviso-assinatura', dados: { tenantId: 'x' } },
    ]);
    expect(envio.enviadas).toEqual([mensagem]);
  });

  it('sem mensagem montada (ninguém para avisar): não envia nada', async () => {
    const envio = new EnvioEmailFalso();

    await new ConsumidorEnvioEmail(envio, {
      montar: () => Promise.resolve(null),
    }).process(job({ tenantId: 'x' }, 'aviso-assinatura'));

    expect(envio.enviadas).toEqual([]);
  });
});
