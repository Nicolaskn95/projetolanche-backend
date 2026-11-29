import { lojaAdminSchema } from '../../../../../src/contratos';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { CriarContaLojista } from '../../../../../src/modulos/administracao/aplicacao/casos-de-uso/criar-conta-lojista.caso-de-uso';
import { ServicoAssinaturasParaAdministracao } from '../../../../../src/modulos/assinaturas/aplicacao/assinaturas-para-administracao.servico';
import { LojasParaAdministracaoMemoria } from '../../../../apoio/lojas-para-administracao.memoria';
import { RegistroFalso } from '../../../../apoio/registro.falso';
import { RepositorioAssinaturasMemoria } from '../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioPlanosMemoria } from '../../../../apoio/repositorio-planos.memoria';
import { RepositorioUsuariosMemoria } from '../../../../apoio/repositorio-usuarios.memoria';
import type { ContasLojistaParaAdministracao } from '../../../../../src/modulos/autenticacao/aplicacao/portas/contas-lojista-para-administracao.porta';

const TENANT = tenantIdDe('a'.repeat(24));
const CRIADA_EM = new Date('2026-11-29T10:00:00.000Z');
const entrada = {
  nome: 'Bia Souza',
  email: 'bia@example.com',
  nomeLoja: 'Lanche da Bia',
  slug: 'lanche-da-bia',
};

describe('CriarContaLojista (RF14, E6-9 (a))', () => {
  let contas: ContasLojistaParaAdministracao & {
    enviados: string[];
    falhaAoEnviar: boolean;
  };
  let registro: RegistroFalso;
  let criar: CriarContaLojista;

  beforeEach(() => {
    const lojas = new LojasParaAdministracaoMemoria();
    const usuarios = new RepositorioUsuariosMemoria();
    const assinaturas = new RepositorioAssinaturasMemoria();
    contas = {
      enviados: [],
      falhaAoEnviar: false,
      criarSemSenha: (dados) => {
        lojas.lojas.push({
          tenantId: TENANT,
          nome: dados.nomeLoja,
          slug: dados.slug,
          criadoEm: CRIADA_EM,
          situacao: 'teste',
          bloqueadaPeloSuperAdmin: false,
        });
        usuarios.usuarios.push({
          id: 'u1',
          papel: 'lojista',
          tenantId: TENANT,
          nome: dados.nome,
          email: dados.email as never,
          senhaHash: 'x',
        });
        return Promise.resolve({ tenantId: TENANT, usuarioId: 'u1' });
      },
      enviarLinkDefinirSenha(usuarioId) {
        if (this.falhaAoEnviar)
          return Promise.reject(new Error('Redis fora do ar'));
        this.enviados.push(usuarioId);
        return Promise.resolve();
      },
    };
    registro = new RegistroFalso();
    criar = new CriarContaLojista(
      contas,
      lojas,
      usuarios,
      new ServicoAssinaturasParaAdministracao(
        assinaturas,
        new RepositorioPlanosMemoria(),
        {
          executar: () => Promise.resolve(),
        },
      ),
      registro,
    );
  });

  it('devolve a loja no formato de lojaAdminSchema, em teste, sem assinatura e com o fim do teste 7 dias depois', async () => {
    const loja = await criar.executar(entrada, 'admin-1');

    expect(lojaAdminSchema.parse(loja)).toEqual({
      id: TENANT,
      nome: 'Lanche da Bia',
      slug: 'lanche-da-bia',
      criadoEm: '2026-11-29T10:00:00.000Z',
      situacao: 'teste',
      bloqueadaPeloSuperAdmin: false,
      lojista: { nome: 'Bia Souza', email: 'bia@example.com' },
      assinatura: {
        situacao: 'sem_assinatura',
        fimTeste: '2026-12-06T10:00:00.000Z',
        plano: null,
        proximaCobrancaEm: null,
      },
    });
  });

  it('manda o link de definir a senha do lojista criado', async () => {
    await criar.executar(entrada, 'admin-1');

    expect(contas.enviados).toEqual(['u1']);
    expect(registro.erros).toEqual([]);
  });

  it('falha ao enfileirar o e-mail mantém a conta e registra o erro só com o sub e o tenantId', async () => {
    contas.falhaAoEnviar = true;

    const loja = await criar.executar(entrada, 'admin-1');

    expect(loja.id).toBe(TENANT);
    expect(registro.erros).toEqual([
      expect.stringContaining(
        'Falha ao enviar o link de definir a senha da conta criada.',
      ),
    ]);
    expect(registro.erros[0]).toContain(
      `"superAdminId":"admin-1","tenantId":"${TENANT}"`,
    );
    expect(registro.erros.join()).not.toContain('example.com');
  });

  it('erro ao criar a conta passa adiante sem mandar e-mail', async () => {
    contas.criarSemSenha = () =>
      Promise.reject(new Error('EMAIL_JA_CADASTRADO'));

    await expect(criar.executar(entrada, 'admin-1')).rejects.toThrow(
      'EMAIL_JA_CADASTRADO',
    );
    expect(contas.enviados).toEqual([]);
  });
});
