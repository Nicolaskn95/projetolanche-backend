import type { RepositorioSessoes } from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-sessoes.porta';
import type {
  PrazoSessao,
  SessaoExistente,
  SessaoGravada,
} from '../../src/modulos/autenticacao/dominio/sessao';
import { proximoId } from './ids';

export class RepositorioSessoesMemoria implements RepositorioSessoes {
  sessoes: SessaoExistente[] = [];

  /** O `_id` da sessão gravada por último, que o login ou o cadastro puseram no token como `sid`. */
  get idDaUltima(): string {
    return this.sessoes[this.sessoes.length - 1].id;
  }

  criar(sessao: SessaoGravada): Promise<string> {
    const id = proximoId();
    this.sessoes.push({ ...sessao, id });
    return Promise.resolve(id);
  }

  buscarPorTokenHash(tokenHash: string): Promise<SessaoExistente | null> {
    return Promise.resolve(
      this.sessoes.find((sessao) => sessao.tokenHash === tokenHash) ?? null,
    );
  }

  buscarPorId(id: string): Promise<SessaoExistente | null> {
    return Promise.resolve(
      this.sessoes.find((sessao) => sessao.id === id) ?? null,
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

  revogarOutrasDoUsuario(
    usuarioId: string,
    sessaoMantidaId: string,
  ): Promise<string[]> {
    const revogadas = this.sessoes.filter(
      (sessao) =>
        sessao.usuarioId === usuarioId && sessao.id !== sessaoMantidaId,
    );
    this.sessoes = this.sessoes.filter((sessao) => !revogadas.includes(sessao));
    return Promise.resolve(revogadas.map((sessao) => sessao.id));
  }
}
