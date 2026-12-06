import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';

const SENHA = 'Senha-forte-123';

describe('Entrar', () => {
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

  async function erroAoEntrar(email: string, senha: string): Promise<unknown> {
    return mundo.entrar
      .executar({ email, senha })
      .catch((erro: unknown) => erro);
  }

  it('inicia a sessão do lojista com a loja dele, com o e-mail em qualquer caixa', async () => {
    const { sessao, tokenRenovacao } = await mundo.entrar.executar({
      email: 'ANA@Exemplo.com',
      senha: SENHA,
    });

    const [usuario] = mundo.usuarios.usuarios;
    const [loja] = mundo.lojas.lojas;
    expect(sessao).toEqual({
      tokenAcesso: JSON.stringify({
        sub: usuario.id,
        papel: 'lojista',
        tenantId: loja.id,
        sid: mundo.sessoes.idDaUltima,
      }),
      validadeSegundos: 900,
      papel: 'lojista',
      usuario: { id: usuario.id, nome: 'Ana Silva', email: 'ana@exemplo.com' },
      loja: { id: loja.id, nome: 'Lanche da Ana', slug: 'lanche-da-ana' },
    });
    expect(tokenRenovacao).toBe('token-renovacao-2');
    expect(mundo.sessoes.sessoes).toHaveLength(2);
    expect(mundo.sessoes.sessoes[1].tokenHash).toBe(
      'sha256(token-renovacao-2)',
    );
  });

  it('inicia a sessão do Super Admin sem loja', async () => {
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000bb',
      nome: 'Root',
      email: normalizarEmail('root@exemplo.com'),
      senhaHash: `hash:${SENHA}`,
      papel: 'super_admin',
    });

    const { sessao } = await mundo.entrar.executar({
      email: 'root@exemplo.com',
      senha: SENHA,
    });

    expect(sessao).toEqual({
      tokenAcesso: JSON.stringify({
        sub: '0000000000000000000000bb',
        papel: 'super_admin',
        sid: mundo.sessoes.idDaUltima,
      }),
      validadeSegundos: 900,
      papel: 'super_admin',
      usuario: {
        id: '0000000000000000000000bb',
        nome: 'Root',
        email: 'root@exemplo.com',
      },
    });
    expect(mundo.sessoes.sessoes[1].tenantId).toBeNull();
  });

  it('responde o mesmo CREDENCIAIS_INVALIDAS para senha errada e e-mail inexistente', async () => {
    const senhaErrada = await erroAoEntrar('ana@exemplo.com', 'outra-senha');
    const emailInexistente = await erroAoEntrar('ninguem@exemplo.com', SENHA);

    expect(senhaErrada).toBeInstanceOf(ErroAplicacao);
    expect(emailInexistente).toEqual(senhaErrada);
    expect(senhaErrada).toMatchObject({
      codigo: 'CREDENCIAIS_INVALIDAS',
      detalhes: [],
    });
    expect(mundo.sessoes.sessoes).toHaveLength(1);
  });

  it('confere a senha mesmo quando o e-mail não tem conta, para o tempo não revelar quem é cadastrado', async () => {
    await erroAoEntrar('ninguem@exemplo.com', SENHA);

    expect(mundo.hashSenha.conferencias).toEqual([
      { senha: SENHA, hash: null },
    ]);
  });

  it('não inicia sessão de lojista cuja loja não existe mais', async () => {
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000cc',
      nome: 'Órfão',
      email: normalizarEmail('orfao@exemplo.com'),
      senhaHash: `hash:${SENHA}`,
      papel: 'lojista',
      tenantId: tenantIdDe('ffffffffffffffffffffffff'),
    });

    expect(await erroAoEntrar('orfao@exemplo.com', SENHA)).toMatchObject({
      codigo: 'CREDENCIAIS_INVALIDAS',
    });
    expect(mundo.sessoes.sessoes).toHaveLength(1);
  });
});
