import { ObterAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/obter-assinatura.caso-de-uso';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import { RepositorioAssinaturasMemoria } from '../../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioPlanosMemoria } from '../../../../../apoio/repositorio-planos.memoria';
import { SituacaoLojaMemoria } from '../../../../../apoio/situacao-loja.memoria';

const ANA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const BIA = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const CRIADA = new Date('2026-11-01T12:00:00.000Z');

describe('ObterAssinatura (RF15, RF32)', () => {
  let lojas: SituacaoLojaMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let planos: RepositorioPlanosMemoria;
  let obter: ObterAssinatura;
  /** B48: a reavaliação que roda antes da leitura; o teste escolhe o que ela grava. */
  let aoReavaliar: (tenantId: TenantId) => Promise<void>;

  beforeEach(() => {
    lojas = new SituacaoLojaMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    planos = new RepositorioPlanosMemoria();
    aoReavaliar = () => Promise.resolve();
    obter = new ObterAssinatura(lojas, assinaturas, planos, {
      executar: (tenantId) => aoReavaliar(tenantId),
    });
  });

  it('B48: reavalia a loja antes de ler, e devolve a situação reavaliada', async () => {
    const ana = lojas.incluir(ANA, CRIADA);
    aoReavaliar = async (tenantId) => {
      await lojas.gravarSituacao(tenantId, 'teste', 'inadimplente');
    };

    expect((await obter.executar(ana)).situacaoLoja).toBe('inadimplente');
  });

  it('loja em teste: sem plano nem cobrança, com o fim do teste 7 dias depois da criação', async () => {
    const ana = lojas.incluir(ANA, CRIADA);

    expect(await obter.executar(ana)).toEqual({
      situacaoLoja: 'teste',
      situacao: 'sem_assinatura',
      fimTeste: '2026-11-08T12:00:00.000Z',
      plano: null,
      proximaCobrancaEm: null,
      vencimentoEm: '2026-11-08T12:00:00.000Z',
      bloqueioEm: '2026-11-11T12:00:00.000Z',
      bloqueadaPeloSuperAdmin: false,
    });
  });

  it('segunda versão: vencimento gravado, bloqueio 3 dias depois e o bloqueio pelo Super Admin da loja', async () => {
    const ana = lojas.incluir(ANA, CRIADA, 'bloqueada', true);
    await assinaturas.criarEmTeste(ana, CRIADA);
    await assinaturas.avancarVencimento(
      ana,
      new Date('2027-01-08T12:00:00.000Z'),
    );

    expect(await obter.executar(ana)).toMatchObject({
      vencimentoEm: '2027-01-08T12:00:00.000Z',
      bloqueioEm: '2027-01-11T12:00:00.000Z',
      bloqueadaPeloSuperAdmin: true,
    });
  });

  it('loja anterior à etapa 6 recebe a assinatura gravada na primeira leitura, e uma só', async () => {
    const ana = lojas.incluir(ANA, CRIADA);

    await obter.executar(ana);
    await obter.executar(ana);

    expect(assinaturas.assinaturas).toHaveLength(1);
  });

  it('a situação da loja vem da loja, não da assinatura', async () => {
    const ana = lojas.incluir(ANA, CRIADA, 'ativa');

    expect((await obter.executar(ana)).situacaoLoja).toBe('ativa');
  });

  it('com plano assinado: nome atual do plano e o valor gravado na assinatura', async () => {
    const ana = lojas.incluir(ANA, CRIADA);
    const plano = await planos.inserir({ nome: 'Pro', valorMensal: 9900 });
    await planos.atualizar(plano.id, { nome: 'Pro Max', valorMensal: 12000 });
    assinaturas.assinaturas.push({
      ...(await assinaturas.obterOuCriar(ana, CRIADA)),
      situacao: 'autorizada',
      planoId: plano.id,
      valorMensal: 9900,
      proximaCobrancaEm: new Date('2026-12-01T00:00:00.000Z'),
    });
    assinaturas.assinaturas.shift();

    expect(await obter.executar(ana)).toMatchObject({
      situacao: 'autorizada',
      plano: { id: plano.id, nome: 'Pro Max', valorMensal: 9900 },
      proximaCobrancaEm: '2026-12-01T00:00:00.000Z',
    });
  });

  it('plano sem valor gravado (dado inconsistente) não vira plano com valor inventado', async () => {
    const ana = lojas.incluir(ANA, CRIADA);
    const plano = await planos.inserir({ nome: 'Pro', valorMensal: 9900 });
    await assinaturas.criarEmTeste(ana, CRIADA);
    assinaturas.assinaturas[0] = {
      ...assinaturas.assinaturas[0],
      planoId: plano.id,
      valorMensal: null,
    };

    expect((await obter.executar(ana)).plano).toBeNull();
  });

  it('a loja só vê a própria assinatura', async () => {
    const ana = lojas.incluir(ANA, CRIADA);
    const bia = lojas.incluir(BIA, new Date('2026-11-10T00:00:00.000Z'));

    expect((await obter.executar(ana)).fimTeste).toBe(
      '2026-11-08T12:00:00.000Z',
    );
    expect((await obter.executar(bia)).fimTeste).toBe(
      '2026-11-17T00:00:00.000Z',
    );
  });

  it('loja que não existe mais: NAO_AUTENTICADO, sem criar assinatura', async () => {
    await expect(obter.executar(tenantIdDe(ANA))).rejects.toMatchObject({
      codigo: 'NAO_AUTENTICADO',
    });
    expect(assinaturas.assinaturas).toHaveLength(0);
  });
});
