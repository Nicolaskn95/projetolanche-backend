import type { HashSenha } from '../../src/modulos/autenticacao/aplicacao/portas/hash-senha.porta';

/** Hash previsível ("hash:" + senha), que registra cada conferência. */
export class HashSenhaFalso implements HashSenha {
  readonly conferencias: { senha: string; hash: string | null }[] = [];

  gerar(senha: string): Promise<string> {
    return Promise.resolve(`hash:${senha}`);
  }

  conferir(senha: string, hash: string | null): Promise<boolean> {
    this.conferencias.push({ senha, hash });
    return Promise.resolve(hash === `hash:${senha}`);
  }
}
