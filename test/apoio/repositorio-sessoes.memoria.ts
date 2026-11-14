import type { RepositorioSessoes } from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-sessoes.porta';
import type { SessaoNova } from '../../src/modulos/autenticacao/dominio/sessao';

export class RepositorioSessoesMemoria implements RepositorioSessoes {
  readonly sessoes: SessaoNova[] = [];

  criar(sessao: SessaoNova): Promise<void> {
    this.sessoes.push(sessao);
    return Promise.resolve();
  }
}
