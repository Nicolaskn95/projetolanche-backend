import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ProcessarNotificacaoAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/processar-notificacao-assinatura.caso-de-uso';
import { ReavaliarSituacaoLoja } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/reavaliar-situacao-loja.caso-de-uso';
import { ReceberNotificacaoAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/receber-notificacao-assinatura.caso-de-uso';
import type {
  CobrancaConsultada,
  NotificacaoAssinatura,
} from '../../../../../../src/modulos/assinaturas/aplicacao/portas/cobranca-assinatura.porta';
import { CobrancaAssinaturaFalsa } from '../../../../../apoio/cobranca-assinatura.falsa';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RepositorioAssinaturasMemoria } from '../../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioCobrancasAssinaturaMemoria } from '../../../../../apoio/repositorio-cobrancas-assinatura.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BIA = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CRIADA = new Date('2026-11-29T12:00:00.000Z');
const FIM_TESTE = new Date('2026-12-06T12:00:00.000Z');
const PROXIMA = new Date('2027-01-06T12:00:00.000Z');

describe('ReceberNotificacaoAssinatura (webhook, RNF08)', () => {
  const requisicao = { cabecalhos: {}, consulta: {} };
  let mp: CobrancaAssinaturaFalsa;
  let fila: NotificacaoAssinatura[];
  let receber: ReceberNotificacaoAssinatura;

  beforeEach(() => {
    mp = new CobrancaAssinaturaFalsa();
    fila = [];
    receber = new ReceberNotificacaoAssinatura(mp, {
      enfileirar: (n) => Promise.resolve(void fila.push(n)),
    });
  });

  it('inválida: false, sem enfileirar', async () => {
    mp.notificacao = { tipo: 'invalida' };

    expect(await receber.executar(requisicao)).toBe(false);
    expect(fila).toEqual([]);
  });

  it('de outro tipo: true, sem enfileirar', async () => {
    expect(await receber.executar(requisicao)).toBe(true);
    expect(fila).toEqual([]);
  });

  it.each(['assinatura', 'cobranca'] as const)(
    'de %s: enfileira só o tipo e o identificador',
    async (tipo) => {
      mp.notificacao = { tipo, idExterno: 'x-1' };

      expect(await receber.executar(requisicao)).toBe(true);
      expect(fila).toEqual([{ tipo, idExterno: 'x-1' }]);
    },
  );
});

describe('ProcessarNotificacaoAssinatura (job notificacao-assinatura; RF32, RNF10)', () => {
  let mp: CobrancaAssinaturaFalsa;
  let assinaturas: RepositorioAssinaturasMemoria;
  let cobrancas: RepositorioCobrancasAssinaturaMemoria;
  let reavaliadas: TenantId[];
  let registro: RegistroFalso;
  let processar: ProcessarNotificacaoAssinatura;

  const da = (tenantId: TenantId) =>
    assinaturas.assinaturas.find((a) => a.tenantId === tenantId)!;

  async function assinada(tenantId: TenantId, idMercadoPago: string) {
    await assinaturas.criarEmTeste(tenantId, CRIADA);
    await assinaturas.gravarPlanoAssinado(tenantId, null, {
      planoId: 'plano-1',
      valorMensal: 9900,
      idMercadoPago,
    });
  }

  function cobranca(
    id: string,
    mudancas: Partial<CobrancaConsultada> = {},
  ): void {
    mp.cobrancas.set(id, {
      idAssinatura: 'mp-ana',
      situacao: 'aprovada',
      valor: 9900,
      cobradaEm: FIM_TESTE,
      ...mudancas,
    });
  }

  beforeEach(async () => {
    mp = new CobrancaAssinaturaFalsa();
    assinaturas = new RepositorioAssinaturasMemoria();
    cobrancas = new RepositorioCobrancasAssinaturaMemoria();
    reavaliadas = [];
    registro = new RegistroFalso();
    const reavaliar = new ReavaliarSituacaoLoja();
    jest.spyOn(reavaliar, 'executar').mockImplementation((tenantId) => {
      reavaliadas.push(tenantId);
      return Promise.resolve();
    });
    processar = new ProcessarNotificacaoAssinatura(
      mp,
      assinaturas,
      cobrancas,
      reavaliar,
      registro,
    );
    await assinada(ANA, 'mp-ana');
    mp.assinaturas.set('mp-ana', {
      situacao: 'autorizada',
      proximaCobrancaEm: PROXIMA,
      referencia: ANA,
    });
  });

  describe('notificação de assinatura', () => {
    it('grava a situação e a próxima cobrança sem mexer no vencimento, e reavalia a loja', async () => {
      await processar.executar({ tipo: 'assinatura', idExterno: 'mp-ana' });

      expect(da(ANA)).toMatchObject({
        situacao: 'autorizada',
        proximaCobrancaEm: PROXIMA,
        vencimentoEm: FIM_TESTE,
      });
      expect(reavaliadas).toEqual([ANA]);
    });

    it('de uma assinatura que não está gravada: não consulta nem grava nada', async () => {
      mp.fora.add('consultarAssinatura');

      await processar.executar({ tipo: 'assinatura', idExterno: 'mp-velha' });

      expect(da(ANA).situacao).toBe('aguardando_autorizacao');
      expect(reavaliadas).toEqual([]);
    });

    it('Mercado Pago fora: lança, para o job ser repetido', async () => {
      mp.fora.add('consultarAssinatura');

      await expect(
        processar.executar({ tipo: 'assinatura', idExterno: 'mp-ana' }),
      ).rejects.toThrow();
    });
  });

  describe('notificação de cobrança', () => {
    it('aprovada: grava a cobrança, a situação relida e o novo vencimento, e reavalia a loja', async () => {
      cobranca('c-1');

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(cobrancas.cobrancas).toEqual([
        {
          tenantId: ANA,
          idCobranca: 'c-1',
          idAssinatura: 'mp-ana',
          valor: 9900,
          cobradaEm: FIM_TESTE,
        },
      ]);
      expect(da(ANA)).toMatchObject({
        situacao: 'autorizada',
        proximaCobrancaEm: PROXIMA,
        vencimentoEm: PROXIMA,
      });
      expect(reavaliadas).toEqual([ANA]);
      expect(registro.erros).toEqual([]);
      expect(registro.avisos).toEqual([]);
    });

    it('duas cobranças em meses seguidos: o vencimento avança duas vezes', async () => {
      cobranca('c-1');
      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });
      const seguinte = new Date('2027-02-06T12:00:00.000Z');
      cobranca('c-2', { cobradaEm: PROXIMA });
      mp.assinaturas.set('mp-ana', {
        situacao: 'autorizada',
        proximaCobrancaEm: seguinte,
        referencia: ANA,
      });

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-2' });

      expect(cobrancas.cobrancas).toHaveLength(2);
      expect(da(ANA).vencimentoEm).toEqual(seguinte);
    });

    it('RNF10: a mesma cobrança 3 vezes grava uma linha e o mesmo vencimento', async () => {
      cobranca('c-1');

      for (let i = 0; i < 3; i += 1) {
        await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });
      }

      expect(cobrancas.cobrancas).toHaveLength(1);
      expect(da(ANA).vencimentoEm).toEqual(PROXIMA);
    });

    it('RNF10: repetida depois de falhar entre gravar a cobrança e o vencimento, termina com o vencimento avançado', async () => {
      cobranca('c-1');
      mp.fora.add('consultarAssinatura');
      await expect(
        processar.executar({ tipo: 'cobranca', idExterno: 'c-1' }),
      ).rejects.toThrow();
      expect(cobrancas.cobrancas).toHaveLength(1);
      expect(da(ANA).vencimentoEm).toEqual(FIM_TESTE);

      mp.fora.clear();
      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(cobrancas.cobrancas).toHaveLength(1);
      expect(da(ANA).vencimentoEm).toEqual(PROXIMA);
    });

    it('sem próxima cobrança posterior: a data da cobrança + 1 mês, com aviso no log', async () => {
      cobranca('c-1', { cobradaEm: new Date('2027-01-31T15:00:00.000Z') });
      mp.assinaturas.set('mp-ana', {
        situacao: 'autorizada',
        proximaCobrancaEm: null,
        referencia: ANA,
      });

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(da(ANA).vencimentoEm).toEqual(
        new Date('2027-02-28T15:00:00.000Z'),
      );
      expect(registro.avisos).toHaveLength(1);
      expect(registro.avisos[0]).toContain(ANA);
    });

    it('o vencimento nunca volta', async () => {
      cobranca('c-1', { cobradaEm: new Date('2026-10-01T12:00:00.000Z') });
      mp.assinaturas.set('mp-ana', {
        situacao: 'autorizada',
        proximaCobrancaEm: null,
        referencia: ANA,
      });

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(da(ANA).vencimentoEm).toEqual(FIM_TESTE);
    });

    it.each(['recusada', 'pendente', 'outra'] as const)(
      '%s: não grava nada nem reavalia',
      async (situacao) => {
        cobranca('c-1', { situacao });

        await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

        expect(cobrancas.cobrancas).toEqual([]);
        expect(da(ANA)).toMatchObject({
          situacao: 'aguardando_autorizacao',
          vencimentoEm: FIM_TESTE,
        });
        expect(reavaliadas).toEqual([]);
      },
    );

    it('valor aprovado diferente do assinado: grava assim mesmo e faz log de erro com o tenantId', async () => {
      cobranca('c-1', { valor: 4900 });

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(cobrancas.cobrancas[0].valor).toBe(4900);
      expect(da(ANA).vencimentoEm).toEqual(PROXIMA);
      expect(registro.erros).toHaveLength(1);
      expect(registro.erros[0]).toContain(ANA);
      expect(registro.erros[0]).toContain('4900');
    });

    it('de uma assinatura antiga da loja (substituída): log de erro com o idAssinatura, sem mudar a atual', async () => {
      cobranca('c-1', { idAssinatura: 'mp-antiga' });

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(cobrancas.cobrancas).toEqual([]);
      expect(da(ANA).vencimentoEm).toEqual(FIM_TESTE);
      expect(registro.erros).toHaveLength(1);
      expect(registro.erros[0]).toContain('mp-antiga');
    });

    it('RNF14: a cobrança de uma loja só muda a assinatura dela', async () => {
      await assinada(BIA, 'mp-bia');
      cobranca('c-1');

      await processar.executar({ tipo: 'cobranca', idExterno: 'c-1' });

      expect(da(BIA)).toMatchObject({
        situacao: 'aguardando_autorizacao',
        vencimentoEm: FIM_TESTE,
      });
    });
  });
});

describe('ReavaliarSituacaoLoja (B47: sem efeito)', () => {
  it('resolve sem fazer nada', async () => {
    await expect(
      new ReavaliarSituacaoLoja().executar(ANA),
    ).resolves.toBeUndefined();
  });
});
