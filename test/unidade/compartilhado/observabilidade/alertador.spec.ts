import { Logger } from '@nestjs/common';

import {
  Alertador,
  type LeitorFilas,
} from '../../../../src/compartilhado/observabilidade/alertador';
import {
  avisarFalhaDeJobWebhook,
  avisarRecusaDeWebhook,
  ligarAlertador,
} from '../../../../src/compartilhado/observabilidade/alertas-ativos';
import { ServicoAlertas } from '../../../../src/compartilhado/observabilidade/servico-alertas';
import type { LeituraFila } from '../../../../src/compartilhado/observabilidade/regras-alertas';
import { EnvioEmailFalso } from '../../../apoio/envio-email.falso';
import { RegistroFalso } from '../../../apoio/registro.falso';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

const MIN = 60_000;
const DESTINO = 'alertas@exemplo.test';

class LeitorFalso implements LeitorFilas {
  leituras: LeituraFila[] = [];
  falhar: 'erro' | 'travar' | null = null;
  ler(): Promise<LeituraFila[]> {
    if (this.falhar === 'erro') return Promise.reject(new Error('Redis fora'));
    if (this.falhar === 'travar') return new Promise(() => undefined);
    return Promise.resolve(this.leituras);
  }
}

describe('Alertador (seção 11.44)', () => {
  let envio: EnvioEmailFalso;
  let leitor: LeitorFalso;
  let relogio: RelogioFixo;
  let registro: RegistroFalso;
  let alertador: Alertador;

  const montar = (destino: string | null = DESTINO) =>
    new Alertador(envio, leitor, relogio, new Logger('Teste'), destino);

  beforeEach(() => {
    envio = new EnvioEmailFalso();
    leitor = new LeitorFalso();
    relogio = new RelogioFixo();
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    alertador = montar();
  });

  afterEach(() => {
    ligarAlertador(null);
    Logger.overrideLogger(['log']);
    jest.useRealTimers();
  });

  const acumulada = (fila: string): LeituraFila => ({
    fila,
    esperando: 1,
    esperaDesde: new Date(relogio.agora().getTime() - 6 * MIN),
  });

  it('fila com job parado há mais de 5 min: um e-mail e uma linha de log de erro', async () => {
    leitor.leituras = [acumulada('envio-email')];
    await alertador.verificarFilas();
    expect(envio.enviadas).toHaveLength(1);
    expect(envio.enviadas[0]).toMatchObject({
      para: DESTINO,
      assunto: '[Alerta] Fila acumulada',
    });
    expect(envio.enviadas[0]?.texto).toContain('Fila: envio-email');
    expect(registro.erros).toHaveLength(1);
    expect(registro.erros[0]).toContain('envio-email');
  });

  it('mais de 100 jobs esperando alerta com a quantidade', async () => {
    leitor.leituras = [
      { fila: 'webhooks-pix', esperando: 101, esperaDesde: relogio.agora() },
    ];
    await alertador.verificarFilas();
    expect(envio.enviadas[0]?.texto).toContain('Quantidade: 101');
  });

  it('repetida dentro de 30 min não envia; depois de 30 min envia de novo; outra fila não é suprimida', async () => {
    leitor.leituras = [acumulada('envio-email')];
    await alertador.verificarFilas();
    relogio.avancar(29 * MIN);
    leitor.leituras = [acumulada('envio-email')];
    await alertador.verificarFilas();
    expect(envio.enviadas).toHaveLength(1);
    expect(registro.erros).toHaveLength(1);
    leitor.leituras = [acumulada('webhooks-pix')];
    await alertador.verificarFilas();
    expect(envio.enviadas).toHaveLength(2);
    relogio.avancar(MIN);
    leitor.leituras = [acumulada('envio-email')];
    await alertador.verificarFilas();
    expect(envio.enviadas).toHaveLength(3);
  });

  it('fila saudável não alerta', async () => {
    leitor.leituras = [
      { fila: 'envio-email', esperando: 3, esperaDesde: relogio.agora() },
    ];
    await alertador.verificarFilas();
    expect(envio.enviadas).toHaveLength(0);
    expect(registro.erros).toHaveLength(0);
  });

  it('Redis fora: alerta "filas ilegíveis" sem lançar', async () => {
    leitor.falhar = 'erro';
    await expect(alertador.verificarFilas()).resolves.toBeUndefined();
    expect(envio.enviadas[0]?.assunto).toBe('[Alerta] Filas ilegíveis');
  });

  it('leitura que trava passa do tempo limite e alerta', async () => {
    jest.useFakeTimers();
    leitor.falhar = 'travar';
    const verificacao = alertador.verificarFilas();
    await jest.advanceTimersByTimeAsync(1500);
    await verificacao;
    expect(envio.enviadas[0]?.assunto).toBe('[Alerta] Filas ilegíveis');
  });

  it('4 recusas de webhook em 10 min não alertam; a 5ª alerta', async () => {
    for (let i = 0; i < 4; i++) await alertador.registrarRecusaWebhook();
    expect(envio.enviadas).toHaveLength(0);
    await alertador.registrarRecusaWebhook();
    expect(envio.enviadas).toHaveLength(1);
    expect(envio.enviadas[0]?.assunto).toBe(
      '[Alerta] Webhook recusado várias vezes',
    );
    expect(envio.enviadas[0]?.texto).toContain('Quantidade: 5');
  });

  it('recusa de exatamente 10 min ainda conta na janela', async () => {
    for (let i = 0; i < 4; i++) await alertador.registrarRecusaWebhook();
    relogio.avancar(10 * MIN);
    await alertador.registrarRecusaWebhook();
    expect(envio.enviadas).toHaveLength(1);
  });

  it('recusas espalhadas por mais de 10 min não somam', async () => {
    for (let i = 0; i < 5; i++) {
      await alertador.registrarRecusaWebhook();
      relogio.avancar(3 * MIN);
    }
    expect(envio.enviadas).toHaveLength(0);
  });

  it('sem destino: só o log; falha no SMTP vira log e não lança', async () => {
    const semDestino = montar(null);
    await semDestino.avisarWebhookEsgotado('webhooks-pix');
    expect(envio.enviadas).toHaveLength(0);
    expect(registro.erros).toHaveLength(1);

    envio.falhar = true;
    await montar().avisarWebhookEsgotado('conexoes-whatsapp');
    expect(registro.erros).toHaveLength(3);
    expect(registro.erros[2]).toContain('Falha ao enviar o e-mail de alerta');
  });

  it('o e-mail nunca traz o texto do erro nem dado pessoal', async () => {
    leitor.falhar = 'erro';
    jest
      .spyOn(leitor, 'ler')
      .mockRejectedValue(
        new Error('token=SEGREDO ana@exemplo.test 5511900000000'),
      );
    await alertador.verificarFilas();
    const { assunto, texto } = envio.enviadas[0] ?? { assunto: '', texto: '' };
    for (const proibido of ['SEGREDO', 'ana@', '5511900000000']) {
      expect(assunto + texto).not.toContain(proibido);
    }
  });

  describe('ligações com controladores e consumidores', () => {
    const job = (nome: string, feitas: number) => ({
      queueName: 'webhooks-pix',
      name: nome,
      attemptsMade: feitas,
      opts: { attempts: 5 },
    });

    it('recusa de webhook passa pelo alertador ligado', async () => {
      ligarAlertador(alertador);
      for (let i = 0; i < 5; i++) avisarRecusaDeWebhook();
      await new Promise((r) => setImmediate(r));
      expect(envio.enviadas).toHaveLength(1);
    });

    it('sem alertador ligado, nada acontece', () => {
      expect(() => avisarRecusaDeWebhook()).not.toThrow();
    });

    it('job de webhook com tentativas esgotadas alerta e vai ao log; antes disso não', async () => {
      ligarAlertador(alertador);
      const log = new Logger('Teste');
      avisarFalhaDeJobWebhook(
        log,
        job('notificacao-pagamento', 4),
        'notificacao-pagamento',
        new Error('x'),
      );
      expect(registro.erros).toHaveLength(0);
      avisarFalhaDeJobWebhook(
        log,
        job('notificacao-pagamento', 5),
        'notificacao-pagamento',
        new Error('x'),
      );
      await new Promise((r) => setImmediate(r));
      expect(envio.enviadas[0]?.texto).toContain('Fila: webhooks-pix');
      expect(registro.erros.length).toBeGreaterThanOrEqual(1);
    });

    it('job sem `attempts` conta uma tentativa só; sem alertador ligado não lança', () => {
      const log = new Logger('Teste');
      const semAttempts = (feitas: number) => ({
        queueName: 'webhooks-pix',
        name: 'notificacao-pagamento',
        attemptsMade: feitas,
        opts: {},
      });
      avisarFalhaDeJobWebhook(
        log,
        semAttempts(0),
        'notificacao-pagamento',
        new Error('x'),
      );
      expect(registro.erros).toHaveLength(0);
      expect(() =>
        avisarFalhaDeJobWebhook(
          log,
          semAttempts(1),
          'notificacao-pagamento',
          new Error('x'),
        ),
      ).not.toThrow();
      expect(registro.erros).toHaveLength(1);
    });

    it('job indefinido é ignorado', () => {
      avisarFalhaDeJobWebhook(
        new Logger('Teste'),
        undefined,
        'x',
        new Error('x'),
      );
      expect(registro.erros).toHaveLength(0);
    });

    it('outro job da mesma fila (ex: varredura) não alerta', async () => {
      ligarAlertador(alertador);
      avisarFalhaDeJobWebhook(
        new Logger('Teste'),
        job('varrer-conexoes', 5),
        'atualizar-conexao',
        new Error('x'),
      );
      await new Promise((r) => setImmediate(r));
      expect(envio.enviadas).toHaveLength(0);
      expect(registro.erros).toHaveLength(0);
    });
  });

  describe('ServicoAlertas', () => {
    it('verifica a cada intervalo, liga os avisos e para no encerramento', async () => {
      jest.useFakeTimers();
      leitor.leituras = [acumulada('envio-email')];
      let fechado = false;
      const servico = new ServicoAlertas(alertador, MIN, () => {
        fechado = true;
        return Promise.resolve();
      });
      servico.onApplicationBootstrap();
      await jest.advanceTimersByTimeAsync(MIN);
      expect(envio.enviadas).toHaveLength(1);
      await servico.onApplicationShutdown();
      expect(fechado).toBe(true);
      avisarRecusaDeWebhook();
      leitor.leituras = [acumulada('webhooks-pix')];
      await jest.advanceTimersByTimeAsync(5 * MIN);
      expect(envio.enviadas).toHaveLength(1);
    });

    it('depois de uma verificação terminar, a próxima roda', async () => {
      let leituras = 0;
      leitor.ler = () => {
        leituras++;
        return Promise.resolve([]);
      };
      const servico = new ServicoAlertas(alertador, MIN, () =>
        Promise.resolve(),
      );
      await servico.verificar();
      await servico.verificar();
      expect(leituras).toBe(2);
    });

    it('não sobrepõe verificações', () => {
      let leituras = 0;
      leitor.ler = () => {
        leituras++;
        return new Promise(() => undefined);
      };
      const servico = new ServicoAlertas(alertador, MIN, () =>
        Promise.resolve(),
      );
      void servico.verificar();
      void servico.verificar();
      expect(leituras).toBe(1);
    });
  });
});
