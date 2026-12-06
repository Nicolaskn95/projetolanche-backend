import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';

const UMA_HORA = 3_600_000;
const SENHA_ANTIGA = 'Senha-forte-123';
const SENHA_NOVA = 'Senha-nova-456';
const TOKEN = 'token-redefinicao-1';

describe('RedefinirSenha', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  const redefinir = (token = TOKEN) =>
    mundo.redefinirSenha.executar({ token, novaSenha: SENHA_NOVA });
  const entrarCom = (email: string, senha: string) =>
    mundo.entrar.executar({ email, senha });
  const invalido = { codigo: 'TOKEN_REDEFINICAO_INVALIDO' };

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
    await entrarCom('ana@exemplo.com', SENHA_ANTIGA);
    await mundo.solicitarRecuperacaoSenha.executar({
      email: 'ana@exemplo.com',
    });
  });

  it('troca a senha: a nova entra e a antiga não', async () => {
    await expect(redefinir()).resolves.toBeUndefined();

    await expect(
      entrarCom('ana@exemplo.com', SENHA_NOVA),
    ).resolves.toBeDefined();
    await expect(
      entrarCom('ana@exemplo.com', SENHA_ANTIGA),
    ).rejects.toMatchObject({
      codigo: 'CREDENCIAIS_INVALIDAS',
    });
  });

  it('encerra todas as sessões do usuário, e só as dele, sem iniciar outra', async () => {
    const [, bruno] = mundo.usuarios.usuarios;

    await redefinir();

    expect(mundo.sessoes.sessoes.map((sessao) => sessao.usuarioId)).toEqual([
      bruno.id,
    ]);
  });

  it('marca o token como usado e grava tudo dentro de uma unidade de trabalho', async () => {
    const dentroDaUnidade: boolean[] = [];
    const registrar = () => dentroDaUnidade.push(mundo.unidade.emAndamento);
    mundo.usuarios.aoGravar = registrar;
    mundo.tokensRedefinicao.aoGravar = registrar;

    await redefinir();

    expect(mundo.tokensRedefinicao.tokens[0].usadoEm).toEqual(
      mundo.relogio.agora(),
    );
    expect(dentroDaUnidade).toEqual([true, true]);
  });

  it('o link funciona uma vez: usado de novo responde TOKEN_REDEFINICAO_INVALIDO', async () => {
    await redefinir();

    await expect(redefinir()).rejects.toMatchObject(invalido);
  });

  it('dois pedidos ao mesmo tempo com o mesmo link: só um troca a senha', async () => {
    const resultados = await Promise.allSettled([redefinir(), redefinir()]);

    expect(resultados.map((resultado) => resultado.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
  });

  it('vale até o último milissegundo da hora', async () => {
    mundo.relogio.avancar(UMA_HORA - 1);

    await expect(redefinir()).resolves.toBeUndefined();
  });

  it('depois de 1 hora responde TOKEN_REDEFINICAO_INVALIDO e não troca a senha', async () => {
    mundo.relogio.avancar(UMA_HORA);

    await expect(redefinir()).rejects.toMatchObject(invalido);
    await expect(
      entrarCom('ana@exemplo.com', SENHA_ANTIGA),
    ).resolves.toBeDefined();
  });

  it('token desconhecido responde TOKEN_REDEFINICAO_INVALIDO e não encerra sessões', async () => {
    await expect(redefinir('token-inventado')).rejects.toMatchObject(invalido);

    expect(mundo.sessoes.sessoes).toHaveLength(3);
  });
});
