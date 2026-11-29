import {
  LOJAS_POR_PAGINA,
  VarrerAssinaturas,
} from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioAssinaturasMemoria } from '../../../../../apoio/repositorio-assinaturas.memoria';
import { SituacaoLojaMemoria } from '../../../../../apoio/situacao-loja.memoria';

const CRIADA = new Date('2026-11-01T12:00:00.000Z');
/** Bem depois do fim do teste das lojas criadas em CRIADA. */
const AGORA = new Date('2026-12-01T12:00:00.000Z');
const DIA = 24 * 60 * 60 * 1000;
const idDe = (n: number) => n.toString(16).padStart(24, '0');

describe('VarrerAssinaturas (RF32, seção 11.37)', () => {
  let lojas: SituacaoLojaMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let erros: unknown[];
  let varrer: VarrerAssinaturas;
  let reavaliadas: TenantId[];
  let falhaAoReavaliar: TenantId | null;

  beforeEach(() => {
    lojas = new SituacaoLojaMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    erros = [];
    reavaliadas = [];
    falhaAoReavaliar = null;
    varrer = new VarrerAssinaturas(
      lojas,
      assinaturas,
      {
        executar: (tenantId) => {
          if (tenantId === falhaAoReavaliar) {
            return Promise.reject(new Error('banco fora'));
          }
          reavaliadas.push(tenantId);
          return Promise.resolve();
        },
      },
      new RelogioFixo(AGORA),
      { error: (mensagem) => erros.push(mensagem) },
    );
  });

  it('cria a assinatura em teste das lojas que não têm e, rodada de novo, não cria nada', async () => {
    lojas.incluir(idDe(1), CRIADA);
    lojas.incluir(idDe(2), new Date('2026-11-03T00:00:00.000Z'));

    expect(await varrer.executar()).toBe(2);
    expect(assinaturas.assinaturas.map((a) => a.fimTeste)).toEqual([
      new Date('2026-11-08T12:00:00.000Z'),
      new Date('2026-11-10T00:00:00.000Z'),
    ]);
    expect(await varrer.executar()).toBe(0);
    expect(assinaturas.assinaturas).toHaveLength(2);
  });

  it('não mexe na assinatura que já existe', async () => {
    const ana = lojas.incluir(idDe(1), CRIADA);
    await assinaturas.criarEmTeste(ana, new Date('2026-10-01T00:00:00.000Z'));

    expect(await varrer.executar()).toBe(0);
    expect(assinaturas.assinaturas[0].fimTeste).toEqual(
      new Date('2026-10-08T00:00:00.000Z'),
    );
  });

  it('lê as lojas em páginas e confere todas', async () => {
    const total = LOJAS_POR_PAGINA * 2 + 1;
    for (let n = 1; n <= total; n += 1) lojas.incluir(idDe(n), CRIADA);

    expect(await varrer.executar()).toBe(total);
  });

  it('uma página cheia e a seguinte vazia termina sem repetir', async () => {
    for (let n = 1; n <= LOJAS_POR_PAGINA; n += 1)
      lojas.incluir(idDe(n), CRIADA);

    expect(await varrer.executar()).toBe(LOJAS_POR_PAGINA);
  });

  it('o erro de uma loja vai para o log com o tenantId e não impede as outras', async () => {
    lojas.incluir(idDe(1), CRIADA);
    lojas.incluir(idDe(2), CRIADA);
    const original = assinaturas.criarEmTeste.bind(assinaturas);
    assinaturas.criarEmTeste = (tenantId, criadoEm) =>
      tenantId === tenantIdDe(idDe(1))
        ? Promise.reject(new Error('banco fora'))
        : original(tenantId, criadoEm);

    expect(await varrer.executar()).toBe(1);
    expect(assinaturas.assinaturas.map((a) => a.tenantId)).toEqual([idDe(2)]);
    expect(erros).toEqual([
      {
        mensagem: 'Falha ao criar a assinatura da loja.',
        tenantId: idDe(1),
        erro: expect.objectContaining({ mensagem: 'banco fora' }) as unknown,
      },
    ]);
  });

  describe('B48: vencimentos e reavaliação (seção 11.37, passos 2 e 3)', () => {
    /** Teste de quem foi criada em CRIADA terminou em 08/11 12:00 UTC. */
    const venceEm = async (
      n: number,
      vencimentoEm: Date,
      criadaEm = CRIADA,
    ) => {
      const id = lojas.incluir(idDe(n), criadaEm);
      await assinaturas.criarEmTeste(id, criadaEm);
      await assinaturas.avancarVencimento(id, vencimentoEm);
      return id;
    };

    it('grava o vencimento nos documentos sem o campo, a cada varredura', async () => {
      await varrer.executar();

      expect(assinaturas.vencimentosCompletados).toBe(1);
    });

    it('reavalia só quem venceu até agora ou terminou o teste nas últimas 24 horas', async () => {
      const vencida = await venceEm(1, new Date(AGORA.getTime() - 60_000));
      const venceAgora = await venceEm(2, AGORA);
      await venceEm(3, new Date(AGORA.getTime() + 1));
      const pagouNoFimDoTeste = await venceEm(
        4,
        new Date('2026-12-15T00:00:00.000Z'),
        new Date(AGORA.getTime() - 7 * DIA - DIA + 1),
      );
      await venceEm(
        5,
        new Date('2026-12-15T00:00:00.000Z'),
        new Date(AGORA.getTime() - 7 * DIA - DIA - 1),
      );

      await varrer.executar();

      expect(reavaliadas).toEqual([vencida, venceAgora, pagouNoFimDoTeste]);
    });

    it('reavalia em páginas, todas as lojas do filtro', async () => {
      const total = LOJAS_POR_PAGINA + 1;
      for (let n = 1; n <= total; n += 1) lojas.incluir(idDe(n), CRIADA);

      await varrer.executar();

      expect(reavaliadas).toHaveLength(total);
    });

    it('o erro de uma loja vai para o log com o tenantId e não para as outras', async () => {
      lojas.incluir(idDe(1), CRIADA);
      lojas.incluir(idDe(2), CRIADA);
      falhaAoReavaliar = tenantIdDe(idDe(1));

      await varrer.executar();

      expect(reavaliadas).toEqual([idDe(2)]);
      expect(erros).toEqual([
        {
          mensagem: 'Falha ao reavaliar a loja.',
          tenantId: idDe(1),
          erro: expect.objectContaining({ mensagem: 'banco fora' }) as unknown,
        },
      ]);
    });
  });
});
