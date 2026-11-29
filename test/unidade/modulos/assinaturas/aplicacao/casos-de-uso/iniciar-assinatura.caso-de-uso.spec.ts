import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import { IniciarAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/iniciar-assinatura.caso-de-uso';
import type { Plano } from '../../../../../../src/modulos/assinaturas/dominio/plano';
import { CobrancaAssinaturaFalsa } from '../../../../../apoio/cobranca-assinatura.falsa';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioAssinaturasMemoria } from '../../../../../apoio/repositorio-assinaturas.memoria';
import { RepositorioPlanosMemoria } from '../../../../../apoio/repositorio-planos.memoria';
import { SituacaoLojaMemoria } from '../../../../../apoio/situacao-loja.memoria';

const ANA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const CRIADA = new Date('2026-11-29T12:00:00.000Z');
const FIM_TESTE = new Date('2026-12-06T12:00:00.000Z');
const EMAIL = 'ana@example.com';
const RETORNO = 'http://painel.teste/painel/assinatura';

describe('IniciarAssinatura (RF32; E6-4 (a), E6-5 (a), E6-6 (a))', () => {
  let planos: RepositorioPlanosMemoria;
  let lojas: SituacaoLojaMemoria;
  let assinaturas: RepositorioAssinaturasMemoria;
  let emails: Map<TenantId, string>;
  let mp: CobrancaAssinaturaFalsa;
  let relogio: RelogioFixo;
  let registro: RegistroFalso;
  let iniciar: IniciarAssinatura;
  let ana: TenantId;
  let pro: Plano;

  beforeEach(async () => {
    planos = new RepositorioPlanosMemoria();
    lojas = new SituacaoLojaMemoria();
    assinaturas = new RepositorioAssinaturasMemoria();
    emails = new Map();
    mp = new CobrancaAssinaturaFalsa();
    relogio = new RelogioFixo(new Date('2026-11-30T12:00:00.000Z'));
    registro = new RegistroFalso();
    iniciar = new IniciarAssinatura(
      planos,
      lojas,
      assinaturas,
      { obter: (tenantId) => Promise.resolve(emails.get(tenantId) ?? null) },
      mp,
      relogio,
      registro,
      RETORNO,
    );
    ana = lojas.incluir(ANA, CRIADA);
    emails.set(ana, EMAIL);
    pro = await planos.inserir({ nome: 'Pro', valorMensal: 9900 });
  });

  const atual = () => assinaturas.assinaturas.find((a) => a.tenantId === ana)!;

  async function comAssinatura(
    situacao: 'aguardando_autorizacao' | 'pausada' | 'cancelada' | 'autorizada',
  ): Promise<void> {
    await assinaturas.criarEmTeste(ana, CRIADA);
    assinaturas.assinaturas[0] = {
      ...assinaturas.assinaturas[0],
      situacao,
      idMercadoPago: 'mp-antiga',
    };
  }

  it('assina um plano ativo: cria no Mercado Pago, grava aguardando autorização e devolve a página', async () => {
    const resultado = await iniciar.executar(ana, pro.id);

    expect(resultado).toEqual({ urlPagamento: 'https://mp.teste/mp-1' });
    expect(mp.criadas).toEqual([
      {
        referencia: ANA,
        descricao: 'Mensalidade Pro',
        valorMensal: 9900,
        emailPagador: EMAIL,
        inicioCobranca: FIM_TESTE,
        urlRetorno: RETORNO,
      },
    ]);
    expect(atual()).toMatchObject({
      situacao: 'aguardando_autorizacao',
      planoId: pro.id,
      valorMensal: 9900,
      idMercadoPago: 'mp-1',
      proximaCobrancaEm: null,
      fimTeste: FIM_TESTE,
      vencimentoEm: FIM_TESTE,
    });
    expect(registro.infos.join()).toContain(ANA);
    expect(registro.infos.join()).not.toContain(EMAIL);
  });

  it('E6-4 (a): 1 ms antes do fim do teste, a cobrança começa no fim do teste; 1 ms depois, na hora', async () => {
    relogio = new RelogioFixo(new Date(FIM_TESTE.getTime() - 1));
    iniciar = new IniciarAssinatura(
      planos,
      lojas,
      assinaturas,
      { obter: () => Promise.resolve(EMAIL) },
      mp,
      relogio,
      registro,
      RETORNO,
    );
    await iniciar.executar(ana, pro.id);
    relogio.avancar(2);
    assinaturas.assinaturas[0] = {
      ...atual(),
      situacao: 'cancelada',
    };
    await iniciar.executar(ana, pro.id);

    expect(mp.criadas.map((c) => c.inicioCobranca)).toEqual([FIM_TESTE, null]);
  });

  it('E6-5 (a): grava o valor do plano daquele instante; editar o plano depois não muda a assinatura', async () => {
    await iniciar.executar(ana, pro.id);
    await planos.atualizar(pro.id, { nome: 'Pro', valorMensal: 12900 });

    expect(atual().valorMensal).toBe(9900);
  });

  it.each([
    ['inexistente', 'ffffffffffffffffffffffff'],
    ['inativo', 'inativo'],
  ])(
    'plano %s: PLANO_NAO_ENCONTRADO sem chamar o Mercado Pago',
    async (_n, id) => {
      const inativo = await planos.inserir({ nome: 'Velho', valorMensal: 100 });
      await planos.alterarAtivo(inativo.id, false);
      const planoId = id === 'inativo' ? inativo.id : id;

      await expect(iniciar.executar(ana, planoId)).rejects.toMatchObject({
        codigo: 'PLANO_NAO_ENCONTRADO',
      });
      expect(mp.criadas).toHaveLength(0);
    },
  );

  it('E6-6 (a): com assinatura autorizada, ASSINATURA_JA_AUTORIZADA sem chamar o Mercado Pago', async () => {
    await comAssinatura('autorizada');

    await expect(iniciar.executar(ana, pro.id)).rejects.toMatchObject({
      codigo: 'ASSINATURA_JA_AUTORIZADA',
    });
    expect(mp.criadas).toHaveLength(0);
    expect(mp.canceladas).toHaveLength(0);
  });

  it.each(['aguardando_autorizacao', 'pausada'] as const)(
    'E6-6 (a): com %s, cancela a anterior antes de criar a nova',
    async (situacao) => {
      await comAssinatura(situacao);

      await iniciar.executar(ana, pro.id);

      expect(mp.canceladas).toEqual(['mp-antiga']);
      expect(atual().idMercadoPago).toBe('mp-1');
    },
  );

  it('E6-6 (a): com cancelada, cria sem cancelar', async () => {
    await comAssinatura('cancelada');

    await iniciar.executar(ana, pro.id);

    expect(mp.canceladas).toEqual([]);
    expect(atual().idMercadoPago).toBe('mp-1');
  });

  it('falha ao cancelar a anterior: COBRANCA_ASSINATURA_INDISPONIVEL sem criar nem mudar nada', async () => {
    await comAssinatura('pausada');
    const antes = atual();
    mp.fora.add('cancelarAssinatura');

    await expect(iniciar.executar(ana, pro.id)).rejects.toMatchObject({
      codigo: 'COBRANCA_ASSINATURA_INDISPONIVEL',
    });
    expect(mp.criadas).toHaveLength(0);
    expect(atual()).toEqual(antes);
  });

  it('Mercado Pago fora ao criar: COBRANCA_ASSINATURA_INDISPONIVEL sem gravar nada', async () => {
    mp.fora.add('criarAssinatura');

    await expect(iniciar.executar(ana, pro.id)).rejects.toMatchObject({
      codigo: 'COBRANCA_ASSINATURA_INDISPONIVEL',
    });
    expect(atual()).toMatchObject({
      situacao: 'sem_assinatura',
      idMercadoPago: null,
      planoId: null,
    });
  });

  it('erro que não é do Mercado Pago sobe como está', async () => {
    const quebra = new Error('bug');
    mp.aoCriar = () => Promise.reject(quebra);

    await expect(iniciar.executar(ana, pro.id)).rejects.toBe(quebra);
  });

  it('outra requisição gravou antes: cancela a recém-criada e responde COBRANCA_ASSINATURA_INDISPONIVEL', async () => {
    mp.aoCriar = async () => {
      mp.aoCriar = () => Promise.resolve();
      await iniciar.executar(ana, pro.id);
    };

    await expect(iniciar.executar(ana, pro.id)).rejects.toMatchObject({
      codigo: 'COBRANCA_ASSINATURA_INDISPONIVEL',
    });
    expect(atual().idMercadoPago).toBe('mp-2');
    expect(mp.canceladas).toEqual(['mp-1']);
  });

  it('falha ao cancelar a recém-criada só vai para o log, com o tenantId', async () => {
    mp.aoCriar = async () => {
      mp.aoCriar = () => Promise.resolve();
      await iniciar.executar(ana, pro.id);
      mp.fora.add('cancelarAssinatura');
    };

    await expect(iniciar.executar(ana, pro.id)).rejects.toMatchObject({
      codigo: 'COBRANCA_ASSINATURA_INDISPONIVEL',
    });
    expect(registro.erros).toHaveLength(1);
    expect(registro.erros[0]).toContain(ANA);
    expect(registro.erros[0]).toContain('mp-1');
  });

  it('loja sem lojista: NAO_AUTENTICADO sem chamar o Mercado Pago', async () => {
    emails.delete(ana);

    await expect(iniciar.executar(ana, pro.id)).rejects.toMatchObject({
      codigo: 'NAO_AUTENTICADO',
    });
    expect(mp.criadas).toHaveLength(0);
  });

  it('loja que não existe mais: NAO_AUTENTICADO sem criar assinatura', async () => {
    const outra = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
    emails.set(outra, 'bia@example.com');

    await expect(iniciar.executar(outra, pro.id)).rejects.toMatchObject({
      codigo: 'NAO_AUTENTICADO',
    });
    expect(assinaturas.assinaturas).toHaveLength(0);
  });
});
