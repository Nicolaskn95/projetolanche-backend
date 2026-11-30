import type { Logger } from '@nestjs/common';

import type { EnvioEmail } from '../email/envio-email.porta';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../tempo/com-tempo-limite';
import type { Relogio } from '../tempo/relogio.porta';
import { registrarErro } from './registrar-erro';
import {
  alertaSuprimido,
  filaAcumulada,
  JANELA_RECUSAS_WEBHOOK_MS,
  montarEmailAlerta,
  recusasPassaramDoLimite,
  type Alerta,
  type LeituraFila,
} from './regras-alertas';

/** Lê a situação das filas (porta; o adaptador usa o BullMQ). */
export interface LeitorFilas {
  ler(): Promise<LeituraFila[]>;
}

/**
 * Alertas de fila e de webhook (seção 11.44): cada alerta vira log de erro (e evento no GlitchTip) e,
 * com destino configurado, um e-mail enviado direto pelo SMTP, nunca pela fila `envio-email`.
 * O estado (supressão e recusas) fica em memória: um servidor só.
 */
export class Alertador {
  private readonly ultimoEnvio = new Map<string, Date>();
  private recusas: Date[] = [];

  constructor(
    private readonly envio: EnvioEmail,
    private readonly leitor: LeitorFilas,
    private readonly relogio: Relogio,
    private readonly registro: Logger,
    private readonly destino: string | null,
  ) {}

  /** Uma passada da verificação periódica; nunca lança. */
  async verificarFilas(): Promise<void> {
    let leituras: LeituraFila[];
    try {
      leituras = await comTempoLimite(this.leitor.ler(), TEMPO_LIMITE_CURTO_MS);
    } catch (erro) {
      await this.alertar(
        { chave: 'filas-ilegiveis', problema: 'Filas ilegíveis' },
        erro,
      );
      return;
    }
    for (const leitura of leituras) {
      if (!filaAcumulada(leitura, this.relogio.agora())) continue;
      await this.alertar({
        chave: `fila-acumulada:${leitura.fila}`,
        problema: 'Fila acumulada',
        fila: leitura.fila,
        quantidade: leitura.esperando,
      });
    }
  }

  /** Conta a recusa de webhook (assinatura ou token inválido) e alerta ao passar do limite. */
  async registrarRecusaWebhook(): Promise<void> {
    const agora = this.relogio.agora();
    this.recusas = this.recusas.filter(
      (recusa) =>
        agora.getTime() - recusa.getTime() <= JANELA_RECUSAS_WEBHOOK_MS,
    );
    this.recusas.push(agora);
    if (!recusasPassaramDoLimite(this.recusas, agora)) return;
    await this.alertar({
      chave: 'webhook-recusado',
      problema: 'Webhook recusado várias vezes',
      quantidade: this.recusas.length,
    });
  }

  /** Job de webhook com todas as tentativas esgotadas. */
  async avisarWebhookEsgotado(fila: string): Promise<void> {
    await this.alertar({
      chave: `webhook-esgotado:${fila}`,
      problema: 'Webhook com falha: tentativas esgotadas',
      fila,
    });
  }

  private async alertar(
    alerta: Alerta,
    erro: unknown = new Error(alerta.problema),
  ): Promise<void> {
    const agora = this.relogio.agora();
    if (alertaSuprimido(this.ultimoEnvio.get(alerta.chave), agora)) return;
    this.ultimoEnvio.set(alerta.chave, agora);
    registrarErro(this.registro, `Alerta: ${alerta.problema}.`, erro, {
      fila: alerta.fila,
      tenantId: alerta.tenantId,
      numeroPedido: alerta.numeroPedido,
    });
    if (this.destino === null) return;
    const { assunto, texto } = montarEmailAlerta(alerta, agora);
    try {
      await this.envio.enviar({ para: this.destino, assunto, texto });
    } catch (falha) {
      registrarErro(
        this.registro,
        'Falha ao enviar o e-mail de alerta.',
        falha,
      );
    }
  }
}
