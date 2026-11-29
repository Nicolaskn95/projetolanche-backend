import { lojaAdminSchema } from '../../../../../src/contratos';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { AlterarBloqueioLoja } from '../../../../../src/modulos/administracao/aplicacao/casos-de-uso/alterar-bloqueio-loja.caso-de-uso';
import { ServicoAssinaturasParaAdministracao } from '../../../../../src/modulos/assinaturas/aplicacao/assinaturas-para-administracao.servico';
import { ReavaliarSituacaoLoja } from '../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/reavaliar-situacao-loja.caso-de-uso';
import { LojasParaAdministracaoMemoria } from '../../../../apoio/lojas-para-administracao.memoria';
import { RegistroFalso } from '../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioAssinaturasMemoria } from '../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioPlanosMemoria } from '../../../../apoio/repositorio-planos.memoria';
import { RepositorioUsuariosMemoria } from '../../../../apoio/repositorio-usuarios.memoria';
import { SituacaoLojaSobreLojasAdminMemoria } from '../../../../apoio/situacao-loja-sobre-lojas-admin.memoria';

const ANA = tenantIdDe('a'.repeat(24));
/** O teste grátis termina em 08/11/2026; a falta de pagamento começa às 00:00 de 09/11 e o bloqueio vem em 11/11. */
const CRIADA_EM = new Date('2026-11-01T12:00:00.000Z');
const NO_TESTE = new Date('2026-11-03T12:00:00.000Z');
const SEM_PAGAMENTO = new Date('2026-11-09T15:00:00.000Z');
const DEPOIS_DA_TOLERANCIA = new Date('2026-11-20T12:00:00.000Z');

describe('AlterarBloqueioLoja (RF14, E6-1 (a), E6-2 (a))', () => {
  let lojas: LojasParaAdministracaoMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let relogio: RelogioFixo;
  let registro: RegistroFalso;
  let reavaliar: ReavaliarSituacaoLoja;
  let alterar: AlterarBloqueioLoja;

  beforeEach(() => {
    lojas = new LojasParaAdministracaoMemoria();
    lojas.lojas.push({
      tenantId: ANA,
      nome: 'Lanche da Ana',
      slug: 'lanche-da-ana',
      criadoEm: CRIADA_EM,
      situacao: 'teste',
      bloqueadaPeloSuperAdmin: false,
    });
    const usuarios = new RepositorioUsuariosMemoria();
    usuarios.usuarios.push({
      id: 'u1',
      papel: 'lojista',
      tenantId: ANA,
      nome: 'Ana',
      email: 'ana@example.com' as never,
      senhaHash: 'x',
    });
    assinaturas = new RepositorioAssinaturasMemoria();
    relogio = new RelogioFixo(NO_TESTE);
    registro = new RegistroFalso();
    const situacao = new SituacaoLojaSobreLojasAdminMemoria(lojas);
    reavaliar = new ReavaliarSituacaoLoja(
      situacao,
      assinaturas,
      { enfileirar: () => Promise.resolve() },
      relogio,
      registro,
    );
    alterar = new AlterarBloqueioLoja(
      lojas,
      situacao,
      usuarios,
      new ServicoAssinaturasParaAdministracao(
        assinaturas,
        new RepositorioPlanosMemoria(),
        reavaliar,
      ),
      registro,
    );
  });

  it('bloquear uma loja em teste a deixa bloqueada na hora, com a marca do Super Admin, no formato de lojaAdminSchema', async () => {
    const loja = lojaAdminSchema.parse(
      await alterar.executar(ANA, true, 'admin-1'),
    );

    expect(loja).toEqual(
      expect.objectContaining({
        id: ANA,
        situacao: 'bloqueada',
        bloqueadaPeloSuperAdmin: true,
        lojista: { nome: 'Ana', email: 'ana@example.com' },
      }),
    );
    expect((await lojas.obter(ANA))?.situacao).toBe('bloqueada');
  });

  it('desbloquear uma loja em teste devolve a situação teste', async () => {
    await alterar.executar(ANA, true, 'admin-1');

    const loja = await alterar.executar(ANA, false, 'admin-1');

    expect(loja.situacao).toBe('teste');
    expect(loja.bloqueadaPeloSuperAdmin).toBe(false);
  });

  it('desbloquear uma loja com a mensalidade em dia devolve ativa', async () => {
    relogio.avancar(DEPOIS_DA_TOLERANCIA.getTime() - NO_TESTE.getTime());
    await assinaturas.obterOuCriar(ANA, CRIADA_EM);
    assinaturas.assinaturas[0] = {
      ...assinaturas.assinaturas[0],
      vencimentoEm: new Date('2026-12-08T12:00:00.000Z'),
    };
    await alterar.executar(ANA, true, 'admin-1');

    const loja = await alterar.executar(ANA, false, 'admin-1');

    expect(loja.situacao).toBe('ativa');
  });

  it('desbloquear uma loja sem pagamento dentro da tolerância devolve inadimplente', async () => {
    relogio.avancar(SEM_PAGAMENTO.getTime() - NO_TESTE.getTime());
    await alterar.executar(ANA, true, 'admin-1');

    const loja = await alterar.executar(ANA, false, 'admin-1');

    expect(loja.situacao).toBe('inadimplente');
  });

  it('desbloquear uma loja sem pagamento depois da tolerância a deixa bloqueada, sem a marca do Super Admin', async () => {
    relogio.avancar(DEPOIS_DA_TOLERANCIA.getTime() - NO_TESTE.getTime());
    await alterar.executar(ANA, true, 'admin-1');

    const loja = await alterar.executar(ANA, false, 'admin-1');

    expect(loja.situacao).toBe('bloqueada');
    expect(loja.bloqueadaPeloSuperAdmin).toBe(false);
  });

  it('repetir com o mesmo valor devolve a mesma loja', async () => {
    const primeira = await alterar.executar(ANA, true, 'admin-1');
    const segunda = await alterar.executar(ANA, true, 'admin-1');

    expect(segunda).toEqual(primeira);
  });

  it('loja inexistente: LOJA_NAO_ENCONTRADA', async () => {
    await expect(
      alterar.executar(tenantIdDe('b'.repeat(24)), true, 'admin-1'),
    ).rejects.toMatchObject({ codigo: 'LOJA_NAO_ENCONTRADA' });
  });

  it('registra no log o sub do Super Admin e o tenantId da loja, sem e-mail nem nome do lojista (RNF13)', async () => {
    await alterar.executar(ANA, true, 'admin-1');
    await alterar.executar(ANA, false, 'admin-1');

    expect(registro.infos).toEqual([
      expect.stringContaining('Super Admin bloqueou a loja.'),
      expect.stringContaining('Super Admin desbloqueou a loja.'),
    ]);
    expect(registro.infos.join(' ')).toContain(`"tenantId":"${ANA}"`);
    expect(registro.infos.join(' ')).toContain('admin-1');
    expect(registro.infos.join(' ')).not.toContain('ana@example.com');
  });
});
