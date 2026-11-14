/** Hash e conferência de senha (RNF08). A senha nunca é gravada nem registrada em log. */
export interface HashSenha {
  gerar(senha: string): Promise<string>;
  /**
   * Confere a senha com o hash. Com `hash` null (e-mail sem conta), faz o mesmo trabalho e
   * responde false, para o tempo de resposta não revelar quem é cadastrado.
   */
  conferir(senha: string, hash: string | null): Promise<boolean>;
}

export const HASH_SENHA = Symbol('HASH_SENHA');
