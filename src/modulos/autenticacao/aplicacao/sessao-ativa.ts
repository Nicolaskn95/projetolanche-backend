import type { ConsultaSessaoAtiva } from '../../../compartilhado/autenticacao/sessao-ativa.porta';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import { sessaoVigente } from '../dominio/sessao';
import type { RepositorioSessoes } from './portas/repositorio-sessoes.porta';

/** Atende a guarda do token e o canal `/painel` (RF39): a sessão existe, é do usuário e não venceu. */
export class SessaoAtiva implements ConsultaSessaoAtiva {
  constructor(
    private readonly sessoes: RepositorioSessoes,
    private readonly relogio: Relogio,
  ) {}

  async estaAtiva(sid: string, usuarioId: string): Promise<boolean> {
    const sessao = await this.sessoes.buscarPorId(sid);
    return (
      sessao !== null &&
      sessao.usuarioId === usuarioId &&
      sessaoVigente(sessao, this.relogio.agora())
    );
  }
}
