import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';

const SENHA = 'senha-forte-123';

describe('Sair', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: SENHA,
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
    await mundo.entrar.executar({ email: 'ana@exemplo.com', senha: SENHA });
  });

  it('revoga só a sessão do token informado', async () => {
    await mundo.sair.executar('token-renovacao-1');

    expect(mundo.sessoes.sessoes.map((sessao) => sessao.tokenHash)).toEqual([
      'sha256(token-renovacao-2)',
    ]);
  });

  it('sem cookie, não faz nada e não falha', async () => {
    await expect(mundo.sair.executar(null)).resolves.toBeUndefined();
    expect(mundo.sessoes.sessoes).toHaveLength(2);
  });

  it('com token sem sessão, não faz nada e não falha', async () => {
    await expect(
      mundo.sair.executar('token-desconhecido'),
    ).resolves.toBeUndefined();
    expect(mundo.sessoes.sessoes).toHaveLength(2);
  });
});
