import { HashSenhaArgon2 } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/hash-senha.argon2';

describe('HashSenhaArgon2', () => {
  const adaptador = new HashSenhaArgon2();

  it('gera hash argon2id que não contém a senha e confere só a senha certa', async () => {
    const hash = await adaptador.gerar('Senha-forte-123');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain('Senha-forte-123');
    expect(await adaptador.conferir('Senha-forte-123', hash)).toBe(true);
    expect(await adaptador.conferir('senha-errada', hash)).toBe(false);
  });

  it('responde false, sem erro, quando não há hash (e-mail sem conta)', async () => {
    expect(await adaptador.conferir('qualquer-senha', null)).toBe(false);
  });
});
