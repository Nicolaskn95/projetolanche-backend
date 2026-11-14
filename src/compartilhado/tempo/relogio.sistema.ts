import type { Relogio } from './relogio.porta';

/** Adaptador do relógio: o instante atual do sistema. */
export class RelogioSistema implements Relogio {
  agora(): Date {
    return new Date();
  }
}
