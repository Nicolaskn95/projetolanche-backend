import type { MensagemEmail } from './envio-email.porta';
import type { DadosJobEmail } from './fila-email.porta';

/**
 * Monta a mensagem de um job da fila `envio-email`. Quase todo job já leva a mensagem pronta; o
 * `aviso-assinatura` leva só o `tenantId` e as datas, e o e-mail do lojista é lido na hora (RNF13).
 * `null` = não há para quem mandar.
 */
export interface MontagemEmail {
  montar(nomeJob: string, dados: unknown): Promise<MensagemEmail | null>;
}

export const MONTAGEM_EMAIL = Symbol('MONTAGEM_EMAIL');

/** Os jobs que levam a mensagem pronta (`DadosJobEmail`). */
export const montagemMensagemPronta: MontagemEmail = {
  montar: (_nomeJob, dados) =>
    Promise.resolve((dados as DadosJobEmail).mensagem),
};
