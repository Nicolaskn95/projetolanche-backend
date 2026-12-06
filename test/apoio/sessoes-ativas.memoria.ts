import type { ConsultaSessaoAtiva } from '../../src/compartilhado/autenticacao/sessao-ativa.porta';

/** Sessões ativas em memória: o teste diz quais `sid` valem para quais usuários. */
export class SessoesAtivasMemoria implements ConsultaSessaoAtiva {
  private readonly ativas = new Map<string, string>();
  consultas = 0;

  ativar(sid: string, usuarioId: string): void {
    this.ativas.set(sid, usuarioId);
  }

  encerrar(sid: string): void {
    this.ativas.delete(sid);
  }

  estaAtiva(sid: string, usuarioId: string): Promise<boolean> {
    this.consultas += 1;
    return Promise.resolve(this.ativas.get(sid) === usuarioId);
  }
}
