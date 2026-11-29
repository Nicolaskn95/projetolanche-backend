import { metricasPlataformaSchema } from '../../../../../src/contratos';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoAssinaturasParaAdministracao } from '../../../../../src/modulos/assinaturas/aplicacao/assinaturas-para-administracao.servico';
import { ObterMetricasPlataforma } from '../../../../../src/modulos/administracao/aplicacao/casos-de-uso/obter-metricas-plataforma.caso-de-uso';
import type { SituacaoLoja } from '../../../../../src/modulos/lojas/dominio/loja';
import type { PedidosParaAdministracao } from '../../../../../src/modulos/pedidos/aplicacao/portas/pedidos-para-administracao.porta';
import { LojasParaAdministracaoMemoria } from '../../../../apoio/lojas-para-administracao.memoria';
import { RepositorioAssinaturasMemoria } from '../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioPlanosMemoria } from '../../../../apoio/repositorio-planos.memoria';

const idDe = (n: number) => tenantIdDe(n.toString(16).padStart(24, '0'));

describe('ObterMetricasPlataforma (RF34, E6-10 (a))', () => {
  let lojas: LojasParaAdministracaoMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let totalDePedidos: number;
  let obter: ObterMetricasPlataforma;

  function loja(n: number, situacao: SituacaoLoja, valorMensal: number | null) {
    const tenantId = idDe(n);
    const criadoEm = new Date('2026-11-01T12:00:00.000Z');
    lojas.lojas.push({
      tenantId,
      nome: `Lanche ${n}`,
      slug: `lanche-${n}`,
      criadoEm,
      situacao,
      bloqueadaPeloSuperAdmin: false,
    });
    assinaturas.assinaturas.push({
      tenantId,
      situacao: 'autorizada',
      fimTeste: criadoEm,
      planoId: null,
      valorMensal,
      proximaCobrancaEm: null,
      idMercadoPago: null,
      avisoVencimentoEm: null,
      vencimentoEm: criadoEm,
    });
  }

  beforeEach(() => {
    lojas = new LojasParaAdministracaoMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    totalDePedidos = 0;
    const pedidos: PedidosParaAdministracao = {
      contarTodosDaPlataforma: () => Promise.resolve(totalDePedidos),
    };
    obter = new ObterMetricasPlataforma(
      lojas,
      new ServicoAssinaturasParaAdministracao(
        assinaturas,
        new RepositorioPlanosMemoria(),
        {
          executar: () => Promise.resolve(),
        },
      ),
      pedidos,
    );
  });

  it('plataforma vazia: tudo zero', async () => {
    expect(await obter.executar()).toEqual({
      lojas: { teste: 0, ativa: 0, inadimplente: 0, bloqueada: 0, total: 0 },
      receitaMensalRecorrente: 0,
      totalPedidos: 0,
    });
  });

  it('conta cada situação, soma o total e a receita só das ativas, e devolve o total de pedidos', async () => {
    loja(1, 'teste', 3000);
    loja(2, 'ativa', 4990);
    loja(3, 'ativa', 9990);
    loja(4, 'ativa', null);
    loja(5, 'inadimplente', 4990);
    loja(6, 'bloqueada', 4990);
    loja(7, 'bloqueada', 4990);
    totalDePedidos = 12;

    const metricas = await obter.executar();

    expect(metricasPlataformaSchema.parse(metricas)).toEqual({
      lojas: { teste: 1, ativa: 3, inadimplente: 1, bloqueada: 2, total: 7 },
      receitaMensalRecorrente: 14980,
      totalPedidos: 12,
    });
  });

  it('sem cache: a loja que muda de situação muda o número na consulta seguinte', async () => {
    loja(1, 'ativa', 4990);
    expect((await obter.executar()).receitaMensalRecorrente).toBe(4990);

    lojas.lojas[0] = { ...lojas.lojas[0], situacao: 'bloqueada' };

    const depois = await obter.executar();
    expect(depois.receitaMensalRecorrente).toBe(0);
    expect(depois.lojas).toMatchObject({ ativa: 0, bloqueada: 1, total: 1 });
  });
});
