import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import {
  autenticacaoEmMemoria,
  URL_FRONTEND_TESTE,
} from '../../../../../apoio/autenticacao-em-memoria';

const UMA_HORA = 3_600_000;

describe('SolicitarRecuperacaoSenha', () => {
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: 'senha-forte-123',
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
  });

  it('grava só o hash de um token que vale 1 hora e põe na fila o e-mail com o link', async () => {
    const [ana] = mundo.usuarios.usuarios;

    await mundo.solicitarRecuperacaoSenha.executar({
      email: 'Ana@Exemplo.com',
    });

    expect(mundo.tokensRedefinicao.tokens).toEqual([
      {
        usuarioId: ana.id,
        tenantId: mundo.lojas.lojas[0].id,
        tokenHash: 'sha256(token-redefinicao-1)',
        expiraEm: new Date(mundo.relogio.agora().getTime() + UMA_HORA),
        usadoEm: null,
      },
    ]);
    expect(mundo.filaEmail.jobs).toHaveLength(1);
    const [{ job, dados }] = mundo.filaEmail.jobs;
    expect(job).toBe('redefinicao-senha');
    expect(dados.tenantId).toBe(mundo.lojas.lojas[0].id);
    expect(dados.mensagem.para).toBe('ana@exemplo.com');
    expect(dados.mensagem.assunto).toBe('Redefinição de senha');
    expect(dados.mensagem.texto).toContain('Olá, Ana Silva');
    expect(dados.mensagem.texto).toContain(
      `${URL_FRONTEND_TESTE}/painel/redefinir-senha?token=token-redefinicao-1`,
    );
    expect(dados.mensagem.texto).toContain('1 hora');
  });

  it('e-mail sem conta: responde do mesmo jeito, sem gravar token nem enviar e-mail', async () => {
    await expect(
      mundo.solicitarRecuperacaoSenha.executar({
        email: 'ninguem@exemplo.com',
      }),
    ).resolves.toBeUndefined();

    expect(mundo.tokensRedefinicao.tokens).toEqual([]);
    expect(mundo.filaEmail.jobs).toEqual([]);
  });

  it('do Super Admin, o token e o job ficam sem tenantId', async () => {
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000bb',
      nome: 'Admin',
      email: normalizarEmail('admin@exemplo.com'),
      senhaHash: 'hash:senha-admin-123',
      papel: 'super_admin',
    });

    await mundo.solicitarRecuperacaoSenha.executar({
      email: 'admin@exemplo.com',
    });

    expect(mundo.tokensRedefinicao.tokens[0].tenantId).toBeNull();
    expect(mundo.filaEmail.jobs[0].dados.tenantId).toBeNull();
  });
});
