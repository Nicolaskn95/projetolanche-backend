import type { TenantId } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ReavaliarSituacaoLoja } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/reavaliar-situacao-loja.caso-de-uso';
import type { AvisoDeVencimento } from '../../../../../../src/modulos/assinaturas/dominio/situacao-da-loja';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioAssinaturasMemoria } from '../../../../../apoio/repositorio-assinaturas.memoria';
import { SituacaoLojaMemoria } from '../../../../../apoio/situacao-loja.memoria';

const ANA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
/** Criada às 15:30 de São Paulo de 03/12/2026: o teste termina às 15:30 de 10/12. */
const CRIADA = new Date('2026-12-03T15:30:00.000-03:00');
const FIM_TESTE = new Date('2026-12-10T15:30:00.000-03:00');
const SEM_PAGAMENTO = new Date('2026-12-11T00:00:00.000-03:00');
const BLOQUEIO = new Date('2026-12-13T15:30:00.000-03:00');
const PAGO_ATE = new Date('2027-01-10T15:30:00.000-03:00');

describe('ReavaliarSituacaoLoja (seção 11.37, RF33, E6-8 (a), E6-12 (b))', () => {
  let lojas: SituacaoLojaMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let relogio: RelogioFixo;
  let registro: RegistroFalso;
  let avisos: { tenantId: TenantId; aviso: AvisoDeVencimento }[];
  let falhaFila: Error | null;
  let reavaliar: ReavaliarSituacaoLoja;
  let ana: TenantId;

  const situacao = async () => (await lojas.obter(ana))?.situacao;
  const assinatura = () => assinaturas.assinaturas[0];

  beforeEach(() => {
    lojas = new SituacaoLojaMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    relogio = new RelogioFixo(SEM_PAGAMENTO);
    registro = new RegistroFalso();
    avisos = [];
    falhaFila = null;
    reavaliar = new ReavaliarSituacaoLoja(
      lojas,
      assinaturas,
      {
        enfileirar: (tenantId, aviso) => {
          if (falhaFila !== null) return Promise.reject(falhaFila);
          avisos.push({ tenantId, aviso });
          return Promise.resolve();
        },
      },
      relogio,
      registro,
    );
    ana = lojas.incluir(ANA, CRIADA);
  });

  it('teste vencido sem pagamento às 00:00 do dia seguinte: inadimplente e um aviso teste_vencido', async () => {
    await reavaliar.executar(ana);

    expect(await situacao()).toBe('inadimplente');
    expect(avisos).toEqual([
      {
        tenantId: ana,
        aviso: {
          tipo: 'teste_vencido',
          vencimentoEm: FIM_TESTE,
          bloqueioEm: BLOQUEIO,
        },
      },
    ]);
    expect(assinatura().avisoVencimentoEm).toEqual(FIM_TESTE);
  });

  it('a reavaliação seguinte, mesmo depois do bloqueio, não manda outro e-mail', async () => {
    await reavaliar.executar(ana);
    relogio.avancar(BLOQUEIO.getTime() - SEM_PAGAMENTO.getTime());
    await reavaliar.executar(ana);

    expect(await situacao()).toBe('bloqueada');
    expect(avisos).toHaveLength(1);
  });

  it('1 ms antes das 00:00 do dia seguinte: continua teste, sem e-mail', async () => {
    relogio.avancar(-1);

    await reavaliar.executar(ana);

    expect(await situacao()).toBe('teste');
    expect(avisos).toEqual([]);
  });

  it('pagamento aprovado reativa a loja bloqueada por falta de pagamento, sem e-mail', async () => {
    relogio.avancar(BLOQUEIO.getTime() - SEM_PAGAMENTO.getTime());
    await reavaliar.executar(ana);
    await assinaturas.avancarVencimento(ana, PAGO_ATE);

    await reavaliar.executar(ana);

    expect(await situacao()).toBe('ativa');
    expect(avisos).toHaveLength(1);
  });

  it('o próximo vencimento sem pagamento manda um novo aviso, mensalidade_nao_paga', async () => {
    await reavaliar.executar(ana);
    await assinaturas.avancarVencimento(ana, PAGO_ATE);
    relogio.avancar(
      new Date('2027-01-11T00:00:00.000-03:00').getTime() -
        SEM_PAGAMENTO.getTime(),
    );

    await reavaliar.executar(ana);

    expect(await situacao()).toBe('inadimplente');
    expect(avisos.map(({ aviso }) => aviso.tipo)).toEqual([
      'teste_vencido',
      'mensalidade_nao_paga',
    ]);
  });

  it('E6-1 (a): bloqueada pelo Super Admin continua bloqueada com o pagamento, e o lojista é avisado', async () => {
    ana = lojas.incluir(ANA, CRIADA, 'bloqueada', true);

    await reavaliar.executar(ana);
    await assinaturas.avancarVencimento(ana, PAGO_ATE);
    await reavaliar.executar(ana);

    expect(await situacao()).toBe('bloqueada');
    expect(avisos).toHaveLength(1);
  });

  it('sem mudança de situação, não grava', async () => {
    relogio.avancar(-1);
    const gravar = jest.spyOn(lojas, 'gravarSituacao');

    await reavaliar.executar(ana);

    expect(gravar).not.toHaveBeenCalled();
  });

  it('perdeu a corrida pela situação: outra reavaliação já gravou, segue para o aviso', async () => {
    jest.spyOn(lojas, 'gravarSituacao').mockResolvedValue(false);

    await reavaliar.executar(ana);

    expect(await situacao()).toBe('teste');
    expect(avisos).toHaveLength(1);
  });

  it('outra reavaliação marcou o aviso antes: não enfileira de novo', async () => {
    jest.spyOn(assinaturas, 'trocarAviso').mockResolvedValue(false);

    await reavaliar.executar(ana);

    expect(avisos).toEqual([]);
  });

  it('falha ao enfileirar: log com o tenantId, o aviso volta ao lido e a próxima reavaliação tenta de novo', async () => {
    falhaFila = new Error('redis fora');

    await reavaliar.executar(ana);

    expect(registro.erros).toEqual([
      expect.stringContaining(
        'Falha ao enfileirar o aviso de vencimento da loja.',
      ),
    ]);
    expect(registro.erros[0]).toContain(`"tenantId":"${ana}"`);
    expect(registro.erros[0]).toContain('redis fora');
    expect(assinatura().avisoVencimentoEm).toBeNull();

    falhaFila = null;
    await reavaliar.executar(ana);
    expect(avisos).toHaveLength(1);
  });

  it('loja que não existe: não faz nada', async () => {
    await expect(
      reavaliar.executar('cccccccccccccccccccccccc' as TenantId),
    ).resolves.toBeUndefined();
    expect(assinaturas.assinaturas).toEqual([]);
  });
});
