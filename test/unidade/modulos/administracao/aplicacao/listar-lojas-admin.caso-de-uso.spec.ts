import { listaLojasAdminSchema } from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoAssinaturasParaAdministracao } from '../../../../../src/modulos/assinaturas/aplicacao/assinaturas-para-administracao.servico';
import { ListarLojasAdmin } from '../../../../../src/modulos/administracao/aplicacao/casos-de-uso/listar-lojas-admin.caso-de-uso';
import type { LojaParaAdministracao } from '../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-administracao.porta';
import { LojasParaAdministracaoMemoria } from '../../../../apoio/lojas-para-administracao.memoria';
import { RepositorioAssinaturasMemoria } from '../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioPlanosMemoria } from '../../../../apoio/repositorio-planos.memoria';
import { RepositorioUsuariosMemoria } from '../../../../apoio/repositorio-usuarios.memoria';

function idDe(n: number): string {
  return n.toString(16).padStart(24, '0');
}

describe('ListarLojasAdmin (RF14, RF15)', () => {
  let lojas: LojasParaAdministracaoMemoria;
  let usuarios: RepositorioUsuariosMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let planos: RepositorioPlanosMemoria;
  let listar: ListarLojasAdmin;

  function loja(
    n: number,
    criadoEm: Date,
    extras: Partial<LojaParaAdministracao> = {},
  ) {
    const tenantId = tenantIdDe(idDe(n));
    lojas.lojas.push({
      tenantId,
      nome: `Lanche ${n}`,
      slug: `lanche-${n}`,
      criadoEm,
      situacao: 'teste',
      bloqueadaPeloSuperAdmin: false,
      ...extras,
    });
    usuarios.usuarios.push({
      id: `u${n}`,
      papel: 'lojista',
      tenantId,
      nome: `Dono ${n}`,
      email: `dono${n}@exemplo.com` as never,
      senhaHash: 'x',
    });
    return tenantId;
  }

  beforeEach(() => {
    lojas = new LojasParaAdministracaoMemoria();
    usuarios = new RepositorioUsuariosMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    planos = new RepositorioPlanosMemoria();
    listar = new ListarLojasAdmin(
      lojas,
      usuarios,
      new ServicoAssinaturasParaAdministracao(assinaturas, planos, {
        executar: () => Promise.resolve(),
      }),
    );
  });

  it('traz nome, slug, situação, lojista e assinatura de cada loja, da mais nova para a mais antiga', async () => {
    const velha = loja(1, new Date('2026-11-01T12:00:00.000Z'));
    loja(2, new Date('2026-11-10T12:00:00.000Z'), { situacao: 'ativa' });
    const plano = await planos.inserir({ nome: 'Básico', valorMensal: 4900 });
    assinaturas.assinaturas.push({
      tenantId: velha,
      situacao: 'autorizada',
      fimTeste: new Date('2026-11-08T12:00:00.000Z'),
      vencimentoEm: new Date('2026-11-08T12:00:00.000Z'),
      planoId: plano.id,
      valorMensal: 3900,
      proximaCobrancaEm: new Date('2026-12-08T12:00:00.000Z'),
      idMercadoPago: 'mp-1',
      avisoVencimentoEm: null,
    });

    const lista = listaLojasAdminSchema.parse(await listar.executar({}));

    expect(lista.proximoCursor).toBeNull();
    expect(lista.lojas).toEqual([
      {
        id: idDe(2),
        nome: 'Lanche 2',
        slug: 'lanche-2',
        criadoEm: '2026-11-10T12:00:00.000Z',
        situacao: 'ativa',
        bloqueadaPeloSuperAdmin: false,
        lojista: { nome: 'Dono 2', email: 'dono2@exemplo.com' },
        assinatura: {
          situacao: 'sem_assinatura',
          fimTeste: '2026-11-17T12:00:00.000Z',
          plano: null,
          proximaCobrancaEm: null,
        },
      },
      {
        id: idDe(1),
        nome: 'Lanche 1',
        slug: 'lanche-1',
        criadoEm: '2026-11-01T12:00:00.000Z',
        situacao: 'teste',
        bloqueadaPeloSuperAdmin: false,
        lojista: { nome: 'Dono 1', email: 'dono1@exemplo.com' },
        assinatura: {
          situacao: 'autorizada',
          fimTeste: '2026-11-08T12:00:00.000Z',
          plano: { id: plano.id, nome: 'Básico', valorMensal: 3900 },
          proximaCobrancaEm: '2026-12-08T12:00:00.000Z',
        },
      },
    ]);
  });

  it('a loja sem assinatura aparece em teste e passa a ter a assinatura gravada', async () => {
    const tenantId = loja(1, new Date('2026-11-01T12:00:00.000Z'));

    const { lojas: lista } = await listar.executar({});

    expect(lista[0].assinatura.fimTeste).toBe('2026-11-08T12:00:00.000Z');
    expect(assinaturas.assinaturas.map((a) => a.tenantId)).toEqual([tenantId]);
  });

  it('plano removido ou assinatura sem valor aparece sem plano', async () => {
    const tenantId = loja(1, new Date('2026-11-01T12:00:00.000Z'));
    assinaturas.assinaturas.push({
      tenantId,
      situacao: 'cancelada',
      fimTeste: new Date('2026-11-08T12:00:00.000Z'),
      vencimentoEm: new Date('2026-11-08T12:00:00.000Z'),
      planoId: 'inexistente',
      valorMensal: 3900,
      proximaCobrancaEm: null,
      idMercadoPago: null,
      avisoVencimentoEm: null,
    });

    const { lojas: lista } = await listar.executar({});

    expect(lista[0].assinatura.plano).toBeNull();
  });

  it('o plano sem valor gravado na assinatura aparece sem plano', async () => {
    const tenantId = loja(1, new Date('2026-11-01T12:00:00.000Z'));
    const plano = await planos.inserir({ nome: 'Básico', valorMensal: 4900 });
    assinaturas.assinaturas.push({
      tenantId,
      situacao: 'sem_assinatura',
      fimTeste: new Date('2026-11-08T12:00:00.000Z'),
      vencimentoEm: new Date('2026-11-08T12:00:00.000Z'),
      planoId: plano.id,
      valorMensal: null,
      proximaCobrancaEm: null,
      idMercadoPago: null,
      avisoVencimentoEm: null,
    });

    const { lojas: lista } = await listar.executar({});

    expect(lista[0].assinatura.plano).toBeNull();
  });

  it('loja sem lojista gravado aparece com nome e e-mail vazios, sem quebrar a lista', async () => {
    loja(1, new Date('2026-11-01T12:00:00.000Z'));
    usuarios.usuarios = [];

    expect((await listar.executar({})).lojas[0].lojista).toEqual({
      nome: '',
      email: '',
    });
  });

  it('o bloqueio manual gravado na loja aparece na lista', async () => {
    loja(1, new Date('2026-11-01T12:00:00.000Z'), {
      bloqueadaPeloSuperAdmin: true,
    });

    expect((await listar.executar({})).lojas[0].bloqueadaPeloSuperAdmin).toBe(
      true,
    );
  });

  it('120 lojas dão páginas de 50, 50 e 20, sem repetir nem pular, com criadoEm iguais desempatados pelo _id', async () => {
    for (let n = 1; n <= 120; n += 1) {
      loja(n, new Date(Date.UTC(2026, 10, 1, 12, 0, Math.ceil(n / 2))));
    }

    const ids: string[] = [];
    const tamanhos: number[] = [];
    let cursor: string | undefined;
    do {
      const pagina = await listar.executar({ cursor });
      tamanhos.push(pagina.lojas.length);
      ids.push(...pagina.lojas.map((l) => l.id));
      cursor = pagina.proximoCursor ?? undefined;
    } while (cursor !== undefined);

    expect(tamanhos).toEqual([50, 50, 20]);
    expect(new Set(ids).size).toBe(120);
    expect(ids[0]).toBe(idDe(120));
    expect(ids[119]).toBe(idDe(1));
  });

  it('uma página exata de 50 lojas não deixa cursor', async () => {
    for (let n = 1; n <= 50; n += 1) {
      loja(n, new Date(Date.UTC(2026, 10, 1, 12, 0, n)));
    }

    expect((await listar.executar({})).proximoCursor).toBeNull();
  });

  it('cada página faz uma consulta a lojas e uma a assinaturas, não uma por loja', async () => {
    for (let n = 1; n <= 30; n += 1) {
      loja(n, new Date(Date.UTC(2026, 10, 1, 12, 0, n)));
    }

    await listar.executar({});

    expect(lojas.consultas).toBe(1);
    expect(assinaturas.consultasPorLojas).toBe(1);
  });

  it('cursor ilegível é VALIDACAO no campo cursor', async () => {
    const erro = await listar
      .executar({ cursor: 'adulterado' })
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({
      codigo: 'VALIDACAO',
      detalhes: [{ campo: 'cursor', mensagem: 'Página inválida.' }],
    });
  });
});
