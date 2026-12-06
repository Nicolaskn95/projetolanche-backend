import type { CadastrarLojistaEntrada } from '../../../../../../src/contratos';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';

const entrada: CadastrarLojistaEntrada = {
  nome: 'Ana Silva',
  email: 'Ana@Exemplo.com',
  senha: 'Senha-forte-123',
  nomeLoja: 'Lanche da Ana',
  slug: 'lanche-da-ana',
};

describe('CadastrarLojista', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  beforeEach(() => {
    mundo = autenticacaoEmMemoria();
  });

  it('cria a loja em teste e o lojista dono dela, e devolve a sessão do lojista', async () => {
    const { sessao, tokenRenovacao } =
      await mundo.cadastrarLojista.executar(entrada);

    const [loja] = mundo.lojas.lojas;
    const [usuario] = mundo.usuarios.usuarios;
    expect(loja).toMatchObject({
      nome: 'Lanche da Ana',
      slug: 'lanche-da-ana',
      situacao: 'teste',
    });
    expect(usuario).toMatchObject({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      papel: 'lojista',
      tenantId: loja.id,
    });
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
    expect(tokenRenovacao).toBe('token-renovacao-1');
  });

  it('grava só o hash da senha', async () => {
    await mundo.cadastrarLojista.executar(entrada);

    expect(mundo.usuarios.usuarios[0].senhaHash).toBe('hash:Senha-forte-123');
  });

  it('grava a sessão com o hash do token de renovação e a validade de 30 dias', async () => {
    await mundo.cadastrarLojista.executar(entrada);

    expect(mundo.sessoes.sessoes).toEqual([
      {
        id: mundo.sessoes.idDaUltima,
        usuarioId: mundo.usuarios.usuarios[0].id,
        tenantId: mundo.lojas.lojas[0].id,
        tokenHash: 'sha256(token-renovacao-1)',
        ultimoUsoEm: new Date('2026-11-14T22:30:00.000Z'),
        expiraEm: new Date('2026-12-14T22:30:00.000Z'),
      },
    ]);
  });

  it('grava a loja e o usuário dentro da mesma unidade de trabalho', async () => {
    const gravacoes: [string, boolean][] = [];
    mundo.lojas.aoGravar = () =>
      gravacoes.push(['loja', mundo.unidade.emAndamento]);
    mundo.usuarios.aoGravar = () =>
      gravacoes.push(['usuario', mundo.unidade.emAndamento]);

    await mundo.cadastrarLojista.executar(entrada);

    expect(gravacoes).toEqual([
      ['loja', true],
      ['usuario', true],
    ]);
  });

  it('RF32: grava a assinatura em teste dentro da mesma unidade, com o fim do teste 7 dias depois da loja', async () => {
    const gravacoes: boolean[] = [];
    mundo.assinaturas.aoGravar = () =>
      gravacoes.push(mundo.unidade.emAndamento);

    await mundo.cadastrarLojista.executar(entrada);

    expect(gravacoes).toEqual([true]);
    expect(mundo.assinaturas.assinaturas).toEqual([
      {
        tenantId: mundo.lojas.lojas[0].id,
        situacao: 'sem_assinatura',
        fimTeste: new Date('2026-11-21T22:30:00.000Z'),
        planoId: null,
        valorMensal: null,
        proximaCobrancaEm: null,
        idMercadoPago: null,
        vencimentoEm: new Date('2026-11-21T22:30:00.000Z'),
        avisoVencimentoEm: null,
      },
    ]);
  });

  it('recusa slug já usado com SLUG_INDISPONIVEL, sem criar usuário nem sessão', async () => {
    await mundo.cadastrarLojista.executar(entrada);

    await expect(
      mundo.cadastrarLojista.executar({
        ...entrada,
        email: 'outra@exemplo.com',
      }),
    ).rejects.toMatchObject({ codigo: 'SLUG_INDISPONIVEL' });
    expect(mundo.usuarios.usuarios).toHaveLength(1);
    expect(mundo.sessoes.sessoes).toHaveLength(1);
  });

  it('recusa e-mail já usado, em qualquer caixa, com EMAIL_JA_CADASTRADO e sem sessão nova', async () => {
    await mundo.cadastrarLojista.executar(entrada);

    await expect(
      mundo.cadastrarLojista.executar({
        ...entrada,
        email: 'ANA@exemplo.COM',
        slug: 'outra-loja',
      }),
    ).rejects.toMatchObject({ codigo: 'EMAIL_JA_CADASTRADO' });
    expect(mundo.sessoes.sessoes).toHaveLength(1);
  });
});
