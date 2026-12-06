import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';

const SENHA_ANTIGA = 'Senha-forte-123';
const SENHA_NOVA = 'Senha-nova-456';

describe('TrocarSenha (RF39, RF14)', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;
  let sidAparelhoA: string;
  let sidAparelhoB: string;
  let sidOutroUsuario: string;
  let anaId: string;

  const entrarCom = (email: string, senha: string) =>
    mundo.entrar.executar({ email, senha });
  const trocar = (senhaAtual = SENHA_ANTIGA, comSid = true) =>
    mundo.trocarSenha.executar(
      { senhaAtual, novaSenha: SENHA_NOVA },
      {
        sub: anaId,
        papel: 'lojista',
        tenantId: mundo.lojas.lojas[0].id,
        ...(comSid ? { sid: sidAparelhoA } : {}),
      },
    );
  const sessoesDe = (usuarioId: string) =>
    mundo.sessoes.sessoes.filter((sessao) => sessao.usuarioId === usuarioId);

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    for (const [nome, email, slug] of [
      ['Ana Silva', 'ana@exemplo.com', 'lanche-da-ana'],
      ['Bruno Lima', 'bruno@exemplo.com', 'lanche-do-bruno'],
    ]) {
      await mundo.cadastrarLojista.executar({
        nome,
        email,
        senha: SENHA_ANTIGA,
        nomeLoja: `Loja de ${nome}`,
        slug,
      });
    }
    anaId = mundo.usuarios.usuarios[0].id;
    sidAparelhoA = mundo.sessoes.sessoes[0].id;
    await entrarCom('ana@exemplo.com', SENHA_ANTIGA);
    sidAparelhoB = mundo.sessoes.idDaUltima;
    sidOutroUsuario = mundo.sessoes.sessoes[1].id;
  });

  it('com a senha atual certa, grava a nova: ela entra e a antiga não', async () => {
    await expect(trocar()).resolves.toBeUndefined();

    await expect(
      entrarCom('ana@exemplo.com', SENHA_NOVA),
    ).resolves.toBeDefined();
    await expect(
      entrarCom('ana@exemplo.com', SENHA_ANTIGA),
    ).rejects.toMatchObject({ codigo: 'CREDENCIAIS_INVALIDAS' });
  });

  it('encerra as outras sessões do usuário, mantém a do aparelho e não mexe nas de outro usuário', async () => {
    await trocar();

    expect(sessoesDe(anaId).map((sessao) => sessao.id)).toEqual([sidAparelhoA]);
    expect(
      mundo.sessoes.sessoes.some((sessao) => sessao.id === sidOutroUsuario),
    ).toBe(true);
    expect(mundo.sessoes.sessoes.some((s) => s.id === sidAparelhoB)).toBe(
      false,
    );
  });

  it('derruba depois as conexões do tempo real das sessões encerradas, e só delas', async () => {
    await trocar();

    expect(mundo.encerradorConexoes.encerradas).toEqual([sidAparelhoB]);
  });

  it('grava a senha e encerra as sessões dentro da mesma unidade de trabalho', async () => {
    const emAndamento: boolean[] = [];
    mundo.usuarios.aoGravar = () => emAndamento.push(mundo.unidade.emAndamento);

    await trocar();

    expect(emAndamento).toEqual([true]);
  });

  it('senha atual errada: SENHA_ATUAL_INCORRETA e nada muda', async () => {
    await expect(trocar('Senha-errada-999')).rejects.toMatchObject({
      codigo: 'SENHA_ATUAL_INCORRETA',
    });

    expect(mundo.usuarios.usuarios[0].senhaHash).toBe(`hash:${SENHA_ANTIGA}`);
    expect(sessoesDe(anaId)).toHaveLength(2);
    expect(mundo.encerradorConexoes.encerradas).toEqual([]);
  });

  it('falha ao derrubar as conexões vai para o log e não desfaz a troca', async () => {
    mundo.encerradorConexoes.falhar = true;

    await expect(trocar()).resolves.toBeUndefined();

    expect(mundo.usuarios.usuarios[0].senhaHash).toBe(`hash:${SENHA_NOVA}`);
    expect(sessoesDe(anaId)).toHaveLength(1);
    expect(mundo.registro.erros).toHaveLength(1);
    expect(mundo.registro.erros[0]).toContain('tempo real');
  });

  it('nenhuma senha, hash ou sid vai para o log', async () => {
    mundo.encerradorConexoes.falhar = true;

    await trocar();

    const log = mundo.registro.erros.join(' ');
    for (const segredo of [
      SENHA_ANTIGA,
      SENHA_NOVA,
      'hash:',
      sidAparelhoA,
      sidAparelhoB,
    ]) {
      expect(log).not.toContain(segredo);
    }
  });

  it('token sem sid: NAO_AUTENTICADO, sem trocar nada', async () => {
    await expect(trocar(SENHA_ANTIGA, false)).rejects.toMatchObject({
      codigo: 'NAO_AUTENTICADO',
    });

    expect(mundo.usuarios.usuarios[0].senhaHash).toBe(`hash:${SENHA_ANTIGA}`);
  });

  it('usuário que não existe mais: NAO_AUTENTICADO', async () => {
    mundo.usuarios.usuarios = [];

    await expect(trocar()).rejects.toMatchObject({ codigo: 'NAO_AUTENTICADO' });
  });

  it('troca a senha do Super Admin, que não tem loja', async () => {
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000bb',
      nome: 'Root',
      email: normalizarEmail('root@exemplo.com'),
      senhaHash: `hash:${SENHA_ANTIGA}`,
      papel: 'super_admin',
    });
    await entrarCom('root@exemplo.com', SENHA_ANTIGA);
    const sid = mundo.sessoes.idDaUltima;

    await mundo.trocarSenha.executar(
      { senhaAtual: SENHA_ANTIGA, novaSenha: SENHA_NOVA },
      { sub: '0000000000000000000000bb', papel: 'super_admin', sid },
    );

    await expect(
      entrarCom('root@exemplo.com', SENHA_NOVA),
    ).resolves.toBeDefined();
  });
});
