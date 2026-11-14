import type { RepositorioSessoes } from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-sessoes.porta';
import type {
  PrazoSessao,
  SessaoGravada,
} from '../../src/modulos/autenticacao/dominio/sessao';

export class RepositorioSessoesMemoria implements RepositorioSessoes {
  sessoes: SessaoGravada[] = [];

  criar(sessao: SessaoGravada): Promise<void> {
    this.sessoes.push(sessao);
    return Promise.resolve();
  }

  buscarPorTokenHash(tokenHash: string): Promise<SessaoGravada | null> {
    return Promise.resolve(
      this.sessoes.find((sessao) => sessao.tokenHash === tokenHash) ?? null,
    );
  }

  prorrogarPorTokenHash(tokenHash: string, prazo: PrazoSessao): Promise<void> {
    this.sessoes = this.sessoes.map((sessao) =>
      sessao.tokenHash === tokenHash ? { ...sessao, ...prazo } : sessao,
    );
    return Promise.resolve();
  }

  revogarPorTokenHash(tokenHash: string): Promise<void> {
    this.sessoes = this.sessoes.filter(
      (sessao) => sessao.tokenHash !== tokenHash,
    );
    return Promise.resolve();
  }

  revogarTodasDoUsuario(usuarioId: string): Promise<void> {
    this.sessoes = this.sessoes.filter(
      (sessao) => sessao.usuarioId !== usuarioId,
    );
    return Promise.resolve();
  }
}
