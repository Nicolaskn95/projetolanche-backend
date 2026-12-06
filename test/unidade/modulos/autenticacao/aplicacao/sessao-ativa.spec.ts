import { autenticacaoEmMemoria } from '../../../../apoio/autenticacao-em-memoria';
import { SessaoAtiva } from '../../../../../src/modulos/autenticacao/aplicacao/sessao-ativa';

const UM_DIA = 86_400_000;

describe('SessaoAtiva (RF39)', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;
  let consulta: SessaoAtiva;
  let usuarioId: string;
  let sid: string;

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    consulta = new SessaoAtiva(mundo.sessoes, mundo.relogio);
    await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: 'Senha-forte-123',
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
    usuarioId = mundo.usuarios.usuarios[0].id;
    sid = mundo.sessoes.idDaUltima;
  });

  it('é ativa quando existe, é do usuário e ainda vale', async () => {
    expect(await consulta.estaAtiva(sid, usuarioId)).toBe(true);
  });

  it('não é ativa se foi encerrada', async () => {
    await mundo.sessoes.revogarTodasDoUsuario(usuarioId);

    expect(await consulta.estaAtiva(sid, usuarioId)).toBe(false);
  });

  it('não é ativa para outro usuário', async () => {
    expect(await consulta.estaAtiva(sid, '0000000000000000000000dd')).toBe(
      false,
    );
  });

  it('não é ativa se nunca existiu', async () => {
    expect(
      await consulta.estaAtiva('0000000000000000000000ff', usuarioId),
    ).toBe(false);
  });

  it('não é ativa depois de vencida, mesmo que o índice TTL ainda não a tenha apagado', async () => {
    mundo.relogio.avancar(31 * UM_DIA);

    expect(await consulta.estaAtiva(sid, usuarioId)).toBe(false);
  });
});
