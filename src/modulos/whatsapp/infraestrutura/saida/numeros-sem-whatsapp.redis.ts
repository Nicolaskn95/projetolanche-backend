import { createHash } from 'node:crypto';

import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { NumerosSemWhatsapp } from '../../aplicacao/portas/numeros-sem-whatsapp.porta';

/** Um dia: cobre as mensagens do pedido, e quem criar a conta depois volta a receber. */
export const VALIDADE_SEM_WHATSAPP_S = 24 * 60 * 60;

const registro = new Logger('NumerosSemWhatsapp');

/** A chave leva o hash, nunca o telefone (RNF09, RNF13). */
function chaveDe(numero: string): string {
  const hash = createHash('sha256').update(numero).digest('hex');
  return `whatsapp:sem-whatsapp:${hash}`;
}

/** Números sem WhatsApp no Redis da aplicação. Redis fora ou lento só vira log (RNF04). */
export class NumerosSemWhatsappRedis implements NumerosSemWhatsapp {
  constructor(private readonly redis: Redis) {}

  async contem(numero: string): Promise<boolean> {
    const guardado = await this.tentar(() => this.redis.get(chaveDe(numero)));
    return guardado === '1';
  }

  async registrar(numero: string): Promise<void> {
    await this.tentar(() =>
      this.redis.set(chaveDe(numero), '1', 'EX', VALIDADE_SEM_WHATSAPP_S),
    );
  }

  private async tentar<T>(operacao: () => Promise<T>): Promise<T | null> {
    try {
      return await comTempoLimite(operacao(), TEMPO_LIMITE_CURTO_MS);
    } catch (erro) {
      registrarErro(registro, 'Falha no cache de números sem WhatsApp.', erro);
      return null;
    }
  }
}
