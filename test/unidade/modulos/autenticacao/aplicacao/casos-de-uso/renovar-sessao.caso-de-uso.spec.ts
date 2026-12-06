import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';

const SENHA = 'Senha-forte-123';
const UM_DIA = 86_400_000;
const TOKEN_DO_CADASTRO = 'token-renovacao-1';

describe('RenovarSessao', () => {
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
  });

  async function erroAoRenovar(token: string | null): Promise<unknown> {
    return mundo.renovarSessao.executar(token).catch((erro: unknown) => erro);
  }

  it('devolve a sessão com token de acesso novo e mantém o mesmo token de renovação', async () => {
    const [usuario] = mundo.usuarios.usuarios;
    const [loja] = mundo.lojas.lojas;

    const renovada = await mundo.renovarSessao.executar(TOKEN_DO_CADASTRO);

    expect(renovada).toEqual({
      tokenRenovacao: TOKEN_DO_CADASTRO,
      sessao: {
        tokenAcesso: JSON.stringify({
          sub: usuario.id,
          papel: 'lojista',
          tenantId: loja.id,
          sid: mundo.sessoes.idDaUltima,
        }),
        validadeSegundos: 900,
        papel: 'lojista',
        usuario: {
          id: usuario.id,
          nome: 'Ana Silva',
          email: 'ana@exemplo.com',
        },
        loja: { id: loja.id, nome: 'Lanche da Ana', slug: 'lanche-da-ana' },
      },
    });
  });

  it('empurra expiraEm para mais SESSAO_VALIDADE_DIAS dias a partir do uso, na mesma sessão', async () => {
    mundo.relogio.avancar(10 * UM_DIA);

    await mundo.renovarSessao.executar(TOKEN_DO_CADASTRO);

    expect(mundo.sessoes.sessoes).toHaveLength(1);
    expect(mundo.sessoes.sessoes[0]).toMatchObject({
      tokenHash: 'sha256(token-renovacao-1)',
      ultimoUsoEm: new Date('2026-11-24T22:30:00.000Z'),
      expiraEm: new Date('2026-12-24T22:30:00.000Z'),
    });
  });

  it('monta a sessão com os dados atuais do usuário e da loja', async () => {
    const [usuario] = mundo.usuarios.usuarios;
    const [loja] = mundo.lojas.lojas;
    mundo.usuarios.usuarios = [{ ...usuario, nome: 'Ana Souza' }];
    mundo.lojas.lojas = [{ ...loja, nome: 'Lanche Novo' }];

    const { sessao } = await mundo.renovarSessao.executar(TOKEN_DO_CADASTRO);

    expect(sessao).toMatchObject({
      usuario: { nome: 'Ana Souza' },
      loja: { nome: 'Lanche Novo' },
    });
  });

  it('renova a sessão do Super Admin, sem loja', async () => {
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000bb',
      nome: 'Root',
      email: normalizarEmail('root@exemplo.com'),
      senhaHash: `hash:${SENHA}`,
      papel: 'super_admin',
    });
    const { tokenRenovacao } = await mundo.entrar.executar({
      email: 'root@exemplo.com',
      senha: SENHA,
    });

    const { sessao } = await mundo.renovarSessao.executar(tokenRenovacao);

    expect(sessao).toMatchObject({
      papel: 'super_admin',
      tokenAcesso: JSON.stringify({
        sub: '0000000000000000000000bb',
        papel: 'super_admin',
        sid: mundo.sessoes.idDaUltima,
      }),
    });
  });

  describe('responde SESSAO_INVALIDA', () => {
    async function esperarSessaoInvalida(token: string | null): Promise<void> {
      expect(await erroAoRenovar(token)).toMatchObject({
        codigo: 'SESSAO_INVALIDA',
        message: 'Sua sessão terminou. Entre de novo.',
        detalhes: [],
      });
    }

    it('sem cookie', async () => {
      await esperarSessaoInvalida(null);
    });

    it('a token que não corresponde a sessão alguma', async () => {
      await esperarSessaoInvalida('token-desconhecido');
    });

    it('à sessão vencida, sem prorrogá-la', async () => {
      const antes = mundo.sessoes.sessoes[0];
      mundo.relogio.avancar(30 * UM_DIA);

      await esperarSessaoInvalida(TOKEN_DO_CADASTRO);
      expect(mundo.sessoes.sessoes).toEqual([antes]);
    });

    it('quando o usuário da sessão não existe mais', async () => {
      mundo.usuarios.usuarios = [];

      await esperarSessaoInvalida(TOKEN_DO_CADASTRO);
    });

    it('quando a loja do lojista não existe mais', async () => {
      mundo.lojas.lojas = [];

      await esperarSessaoInvalida(TOKEN_DO_CADASTRO);
    });

    it('quando a sessão foi encerrada', async () => {
      await mundo.sair.executar(TOKEN_DO_CADASTRO);

      await esperarSessaoInvalida(TOKEN_DO_CADASTRO);
    });
  });

  it('a sessão vence pela validade deslizante: renovar a mantém viva além do prazo inicial', async () => {
    mundo.relogio.avancar(20 * UM_DIA);
    await mundo.renovarSessao.executar(TOKEN_DO_CADASTRO);
    mundo.relogio.avancar(20 * UM_DIA);

    await expect(
      mundo.renovarSessao.executar(TOKEN_DO_CADASTRO),
    ).resolves.toMatchObject({ tokenRenovacao: TOKEN_DO_CADASTRO });
  });
});
