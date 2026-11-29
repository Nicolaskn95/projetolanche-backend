import { autenticacaoEmMemoria } from '../../../../apoio/autenticacao-em-memoria';

const dados = {
  nome: 'Bia Souza',
  email: 'Bia@Example.com',
  nomeLoja: 'Lanche da Bia',
  slug: 'lanche-da-bia',
};
const UMA_HORA = 3_600_000;

describe('ContasLojista (RF14, E6-9 (a))', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  beforeEach(() => {
    mundo = autenticacaoEmMemoria();
  });

  describe('criarSemSenha', () => {
    it('cria a loja em teste, o lojista com o e-mail em minúsculas e a assinatura em teste, e devolve os ids', async () => {
      const criada = await mundo.contasLojista.criarSemSenha(dados);

      const [loja] = mundo.lojas.lojas;
      const [usuario] = mundo.usuarios.usuarios;
      expect(criada).toEqual({ tenantId: loja.id, usuarioId: usuario.id });
      expect(loja).toMatchObject({
        nome: 'Lanche da Bia',
        slug: 'lanche-da-bia',
        situacao: 'teste',
      });
      expect(usuario).toMatchObject({
        nome: 'Bia Souza',
        email: 'bia@example.com',
        papel: 'lojista',
        tenantId: loja.id,
      });
      expect(mundo.assinaturas.assinaturas).toEqual([
        expect.objectContaining({
          tenantId: loja.id,
          situacao: 'sem_assinatura',
          fimTeste: new Date('2026-11-21T22:30:00.000Z'),
        }),
      ]);
    });

    it('grava só o hash de uma senha aleatória, sem sessão, sem token e sem e-mail', async () => {
      await mundo.contasLojista.criarSemSenha(dados);

      expect(mundo.usuarios.usuarios[0].senhaHash).toBe(
        'hash:senha-aleatoria-1',
      );
      expect(mundo.sessoes.sessoes).toEqual([]);
      expect(mundo.tokensRedefinicao.tokens).toEqual([]);
      expect(mundo.filaEmail.jobs).toEqual([]);
    });

    it('grava tudo dentro da mesma unidade de trabalho', async () => {
      const gravacoes: string[] = [];
      mundo.lojas.aoGravar = () =>
        gravacoes.push(`loja ${mundo.unidade.emAndamento}`);
      mundo.usuarios.aoGravar = () =>
        gravacoes.push(`usuario ${mundo.unidade.emAndamento}`);
      mundo.assinaturas.aoGravar = () =>
        gravacoes.push(`assinatura ${mundo.unidade.emAndamento}`);

      await mundo.contasLojista.criarSemSenha(dados);

      expect(gravacoes).toEqual([
        'loja true',
        'usuario true',
        'assinatura true',
      ]);
    });

    it('falha no meio desfaz a unidade de trabalho', async () => {
      mundo.assinaturas.aoGravar = () => {
        throw new Error('falha');
      };

      await expect(mundo.contasLojista.criarSemSenha(dados)).rejects.toThrow(
        'falha',
      );

      expect(mundo.unidade.desfeitas).toBe(1);
    });

    it('recusa e-mail já usado, em qualquer caixa, e slug já usado', async () => {
      await mundo.contasLojista.criarSemSenha(dados);

      await expect(
        mundo.contasLojista.criarSemSenha({
          ...dados,
          email: 'BIA@example.com',
          slug: 'outra',
        }),
      ).rejects.toMatchObject({ codigo: 'EMAIL_JA_CADASTRADO' });
      await expect(
        mundo.contasLojista.criarSemSenha({
          ...dados,
          email: 'outra@example.com',
        }),
      ).rejects.toMatchObject({ codigo: 'SLUG_INDISPONIVEL' });
    });
  });

  describe('enviarLinkDefinirSenha', () => {
    it('grava só o hash de um token de 1 hora e põe na fila o e-mail "Sua conta foi criada" com o link', async () => {
      const { tenantId, usuarioId } =
        await mundo.contasLojista.criarSemSenha(dados);

      await mundo.contasLojista.enviarLinkDefinirSenha(usuarioId);

      expect(mundo.tokensRedefinicao.tokens).toEqual([
        {
          usuarioId,
          tenantId,
          tokenHash: 'sha256(token-redefinicao-1)',
          expiraEm: new Date(mundo.relogio.agora().getTime() + UMA_HORA),
          usadoEm: null,
        },
      ]);
      expect(mundo.filaEmail.jobs).toEqual([
        {
          job: 'conta-criada',
          dados: {
            tenantId,
            mensagem: {
              para: 'bia@example.com',
              assunto: 'Sua conta foi criada',
              texto: [
                'Olá, Bia Souza.',
                '',
                'A loja Lanche da Bia foi criada na plataforma, com 7 dias de teste grátis.',
                'Defina a sua senha no link abaixo. Ele vale por 1 hora e só pode ser usado uma vez.',
                '',
                'http://localhost:3000/painel/redefinir-senha?token=token-redefinicao-1',
                '',
                'Se o link vencer, use "Esqueci a senha" na tela de entrar.',
              ].join('\n'),
            },
          },
        },
      ]);
    });
  });
});
