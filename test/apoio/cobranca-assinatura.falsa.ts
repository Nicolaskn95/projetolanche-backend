import {
  CobrancaAssinaturaIndisponivel,
  type AssinaturaConsultada,
  type AssinaturaCriada,
  type CobrancaAssinatura,
  type CobrancaConsultada,
  type NotificacaoAssinaturaValidada,
  type NovaAssinaturaMensal,
} from '../../src/modulos/assinaturas/aplicacao/portas/cobranca-assinatura.porta';

/**
 * Mercado Pago falso da assinatura do SaaS: cria assinaturas numeradas, guarda as chamadas e
 * responde as consultas com o que o teste cadastrou. `fora` faz a operação lançar Indisponivel.
 */
export class CobrancaAssinaturaFalsa implements CobrancaAssinatura {
  readonly criadas: NovaAssinaturaMensal[] = [];
  readonly canceladas: string[] = [];
  readonly assinaturas = new Map<string, AssinaturaConsultada>();
  readonly cobrancas = new Map<string, CobrancaConsultada>();
  readonly fora = new Set<keyof CobrancaAssinatura>();
  notificacao: NotificacaoAssinaturaValidada = { tipo: 'ignorar' };
  /** Roda depois de criar e antes de devolver, para o teste simular outra requisição no meio. */
  aoCriar: () => Promise<void> = () => Promise.resolve();

  async criarAssinatura(nova: NovaAssinaturaMensal): Promise<AssinaturaCriada> {
    this.falharSeFora('criarAssinatura');
    this.criadas.push(nova);
    const idExterno = `mp-${this.criadas.length}`;
    await this.aoCriar();
    return { idExterno, urlPagamento: `https://mp.teste/${idExterno}` };
  }

  consultarAssinatura(idExterno: string): Promise<AssinaturaConsultada> {
    this.falharSeFora('consultarAssinatura');
    return Promise.resolve(this.assinaturas.get(idExterno)!);
  }

  consultarCobranca(idCobranca: string): Promise<CobrancaConsultada> {
    this.falharSeFora('consultarCobranca');
    return Promise.resolve(this.cobrancas.get(idCobranca)!);
  }

  cancelarAssinatura(idExterno: string): Promise<void> {
    this.falharSeFora('cancelarAssinatura');
    this.canceladas.push(idExterno);
    return Promise.resolve();
  }

  validarNotificacao(): NotificacaoAssinaturaValidada {
    return this.notificacao;
  }

  private falharSeFora(operacao: keyof CobrancaAssinatura): void {
    if (this.fora.has(operacao)) throw new CobrancaAssinaturaIndisponivel();
  }
}
