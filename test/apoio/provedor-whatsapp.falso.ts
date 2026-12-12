import type {
  ConexaoConsultada,
  NotificacaoWhatsapp,
  ProvedorWhatsapp,
  ResultadoQrCode,
} from '../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';

export interface ChamadaWhatsappFalsa {
  readonly operacao:
    | 'criarInstancia'
    | 'configurarWebhook'
    | 'gerarQrCode'
    | 'consultarConexao'
    | 'enviarTexto';
  readonly instancia: string;
  readonly url?: string;
  readonly numero?: string;
  readonly texto?: string;
  readonly digitandoMs?: number;
}

/** Implementação em memória de `ProvedorWhatsapp` com ganchos para simular falhas e corridas. */
export class ProvedorWhatsappFalso implements ProvedorWhatsapp {
  readonly chamadas: ChamadaWhatsappFalsa[] = [];

  aoCriarInstancia: (instancia: string) => Promise<void> = () =>
    Promise.resolve();

  aoConfigurarWebhook: (instancia: string, url: string) => Promise<void> = () =>
    Promise.resolve();

  aoGerarQrCode: (instancia: string) => Promise<ResultadoQrCode> = () =>
    Promise.resolve({ tipo: 'qr_code', codigoQr: 'qr-padrao' });

  aoConsultarConexao: (instancia: string) => Promise<ConexaoConsultada> = () =>
    Promise.resolve({ estado: 'aberta', numero: '5511987654321' });

  aoEnviarTexto: (
    instancia: string,
    numero: string,
    texto: string,
  ) => Promise<void> = () => Promise.resolve();

  criarInstancia(instancia: string): Promise<void> {
    this.chamadas.push({ operacao: 'criarInstancia', instancia });
    return this.aoCriarInstancia(instancia);
  }

  configurarWebhook(instancia: string, url: string): Promise<void> {
    this.chamadas.push({ operacao: 'configurarWebhook', instancia, url });
    return this.aoConfigurarWebhook(instancia, url);
  }

  gerarQrCode(instancia: string): Promise<ResultadoQrCode> {
    this.chamadas.push({ operacao: 'gerarQrCode', instancia });
    return this.aoGerarQrCode(instancia);
  }

  consultarConexao(instancia: string): Promise<ConexaoConsultada> {
    this.chamadas.push({ operacao: 'consultarConexao', instancia });
    return this.aoConsultarConexao(instancia);
  }

  enviarTexto(
    instancia: string,
    numero: string,
    texto: string,
    digitandoMs: number,
  ): Promise<void> {
    this.chamadas.push({
      operacao: 'enviarTexto',
      instancia,
      numero,
      texto,
      digitandoMs,
    });
    return this.aoEnviarTexto(instancia, numero, texto);
  }

  interpretarNotificacao(_corpo: unknown): NotificacaoWhatsapp {
    return { tipo: 'ignorar' };
  }
}
