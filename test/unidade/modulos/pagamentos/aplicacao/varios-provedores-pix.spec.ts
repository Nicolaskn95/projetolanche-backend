import { CifradorAesGcm } from '../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import type { ProvedorPix } from '../../../../../src/contratos';
import { ConcluirConexaoProvedorPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/concluir-conexao-provedor-pix.caso-de-uso';
import { IniciarConexaoProvedorPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/iniciar-conexao-provedor-pix.caso-de-uso';
import { ServicoCredenciaisPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import { ProvedorIndisponivel } from '../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import type { PagamentoPixNovo } from '../../../../../src/modulos/pagamentos/dominio/pagamento-pix';
import { catalogoCom } from '../../../../apoio/catalogo-provedores-pix';
import { CONFIGURACAO_TESTE } from '../../../../apoio/configuracao-teste';
import { ProvedorPixFalso } from '../../../../apoio/provedor-pix.falso';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioEstadosConexaoPixMemoria } from '../../../../apoio/repositorio-estados-conexao-pix.memoria';
import { RepositorioLojasMemoria } from '../../../../apoio/repositorio-lojas.memoria';
import { RepositorioPagamentosMemoria } from '../../../../apoio/repositorio-pagamentos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const AGORA = new Date('2026-11-21T22:00:00.000Z');
const URL_RETORNO = 'http://localhost:3000/painel/pagamentos/retorno';
const COBRANCA = {
  valor: 3500,
  descricao: 'Pedido',
  chaveIdempotencia: 'c-1',
  cpfPagador: null,
  nomePagador: 'Maria da Silva',
};

describe('vários provedores PIX na mesma porta (RF29, E6-11; seção 12.13, S5-1 e S5-2)', () => {
  let mp: ProvedorPixFalso;
  let pagbank: ProvedorPixFalso;
  let lojas: RepositorioLojasMemoria;
  let estados: RepositorioEstadosConexaoPixMemoria;
  let pagamentos: RepositorioPagamentosMemoria;
  let cifrador: CifradorAesGcm;
  let relogio: RelogioFixo;
  let provedorDaConfiguracao: ProvedorPix;
  let sorteios: number;

  const montar = (...adaptadores: ProvedorPixFalso[]) => {
    const catalogo = catalogoCom(...adaptadores);
    const configuracao = {
      obter: () =>
        Promise.resolve({
          ativo: true,
          provedor: provedorDaConfiguracao,
          exigeCpfPagador: false,
        }),
    };
    const servicoCredenciais = new ServicoCredenciaisPix(
      lojas,
      catalogo,
      cifrador,
      relogio,
    );
    return {
      iniciar: new IniciarConexaoProvedorPix(
        estados,
        { gerar: () => `estado-${(sorteios += 1)}` },
        catalogo,
        relogio,
        URL_RETORNO,
        configuracao,
      ),
      concluir: new ConcluirConexaoProvedorPix(
        estados,
        catalogo,
        lojas,
        cifrador,
        relogio,
        URL_RETORNO,
        configuracao,
      ),
      servico: new ServicoPagamentosPix(
        servicoCredenciais,
        catalogo,
        lojas,
        pagamentos,
        relogio,
      ),
    };
  };
  const completo = () => montar(mp, pagbank);

  const conectar = (provedor: ProvedorPix, extra: object = {}) =>
    lojas.conectarPix(ANA, {
      provedor,
      idConta: 'conta-1',
      tokenAcessoCifrado: cifrador.cifrar(`acesso-${provedor}`),
      tokenRenovacaoCifrado: cifrador.cifrar(`renovacao-${provedor}`),
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
      ...extra,
    });

  const novoPagamento = (provedor: ProvedorPix): PagamentoPixNovo => ({
    pedidoId: 'pedido-1',
    provedor,
    idConta: 'conta-1',
    idExterno: '555',
    copiaECola: 'copia',
    expiraEm: new Date('2026-11-21T22:15:00.000Z'),
    valor: 3500,
  });

  const erroDe = async (promessa: Promise<unknown>) => {
    const erro: unknown = await promessa.catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  };

  beforeEach(() => {
    mp = new ProvedorPixFalso('mercado_pago');
    pagbank = new ProvedorPixFalso('pagbank');
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never];
    estados = new RepositorioEstadosConexaoPixMemoria();
    pagamentos = new RepositorioPagamentosMemoria();
    cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    relogio = new RelogioFixo(AGORA);
    provedorDaConfiguracao = 'pagbank';
    sorteios = 0;
  });

  describe('conexão', () => {
    it('iniciar usa o provedor da configuração e o grava no estado', async () => {
      await completo().iniciar.executar(ANA);

      expect(pagbank.estadosAutorizados).toEqual(['estado-1']);
      expect(mp.estadosAutorizados).toEqual([]);
      expect(estados.estados.map((e) => e.provedor)).toEqual(['pagbank']);
    });

    it('concluir usa o provedor do estado e grava a conexão com ele', async () => {
      const { iniciar, concluir } = completo();
      await iniciar.executar(ANA);

      const resposta = await concluir.executar(ANA, {
        codigo: 'cod',
        estado: 'estado-1',
      });

      expect(resposta.provedor).toBe('pagbank');
      expect(pagbank.codigosTrocados).toHaveLength(1);
      expect(mp.codigosTrocados).toEqual([]);
      expect((await lojas.obter(ANA))?.provedor).toBe('pagbank');
    });

    it('configuração trocada no meio: ESTADO_CONEXAO_INVALIDO, sem trocar o código nem gravar a conexão', async () => {
      const { iniciar, concluir } = completo();
      await iniciar.executar(ANA);
      provedorDaConfiguracao = 'mercado_pago';

      const erro = await erroDe(
        concluir.executar(ANA, { codigo: 'cod', estado: 'estado-1' }),
      );

      expect(erro.codigo).toBe('ESTADO_CONEXAO_INVALIDO');
      expect(mp.codigosTrocados).toEqual([]);
      expect(pagbank.codigosTrocados).toEqual([]);
      expect(await lojas.obter(ANA)).toBeNull();
    });

    it('estado antigo, sem provedor, conclui pelo Mercado Pago', async () => {
      provedorDaConfiguracao = 'mercado_pago';
      estados.estados.push({
        tenantId: ANA,
        estado: 'estado-antigo',
        provedor: undefined,
        expiraEm: new Date(AGORA.getTime() + 60_000),
      });

      const resposta = await completo().concluir.executar(ANA, {
        codigo: 'cod',
        estado: 'estado-antigo',
      });

      expect(resposta.provedor).toBe('mercado_pago');
      expect(mp.codigosTrocados).toHaveLength(1);
    });

    it('estado antigo, sem provedor, com a configuração em outro provedor: ESTADO_CONEXAO_INVALIDO', async () => {
      estados.estados.push({
        tenantId: ANA,
        estado: 'estado-antigo',
        provedor: undefined,
        expiraEm: new Date(AGORA.getTime() + 60_000),
      });

      const erro = await erroDe(
        completo().concluir.executar(ANA, {
          codigo: 'cod',
          estado: 'estado-antigo',
        }),
      );

      expect(erro.codigo).toBe('ESTADO_CONEXAO_INVALIDO');
    });

    it('provedor da configuração sem adaptador: iniciar e concluir respondem PROVEDOR_PIX_INDISPONIVEL, sem gravar', async () => {
      const semPagBank = montar(mp);

      const aoIniciar = await erroDe(semPagBank.iniciar.executar(ANA));
      expect(aoIniciar.codigo).toBe('PROVEDOR_PIX_INDISPONIVEL');
      expect(estados.estados).toEqual([]);

      estados.estados.push({
        tenantId: ANA,
        estado: 'estado-pb',
        provedor: 'pagbank',
        expiraEm: new Date(AGORA.getTime() + 60_000),
      });
      const aoConcluir = await erroDe(
        semPagBank.concluir.executar(ANA, {
          codigo: 'cod',
          estado: 'estado-pb',
        }),
      );
      expect(aoConcluir.codigo).toBe('PROVEDOR_PIX_INDISPONIVEL');
      expect(await lojas.obter(ANA)).toBeNull();
    });
  });

  describe('cobrança e credenciais (provedor da conexão da loja)', () => {
    it('a cobrança usa o provedor da conexão, mesmo com a configuração em outro', async () => {
      provedorDaConfiguracao = 'mercado_pago';
      conectar('pagbank');

      const gerada = await completo().servico.gerarCobranca(ANA, COBRANCA);

      expect(gerada.provedor).toBe('pagbank');
      expect(pagbank.cobrancas.map((c) => c.tokenAcesso)).toEqual([
        'acesso-pagbank',
      ]);
      expect(mp.cobrancas).toEqual([]);
    });

    it('conexão num provedor sem adaptador: a cobrança responde PROVEDOR_PIX_INDISPONIVEL', async () => {
      conectar('pagbank');

      const erro = await erroDe(
        montar(mp).servico.gerarCobranca(ANA, COBRANCA),
      );

      expect(erro.codigo).toBe('PROVEDOR_PIX_INDISPONIVEL');
    });

    it('a renovação das credenciais usa o provedor da conexão', async () => {
      conectar('pagbank', { expiraEm: AGORA });
      pagbank.aoRenovar = () =>
        Promise.resolve({
          tokenAcesso: 'novo',
          tokenRenovacao: 'novo-renovacao',
          expiraEm: new Date('2027-05-20T00:00:00.000Z'),
        });

      await completo().servico.gerarCobranca(ANA, COBRANCA);

      expect(pagbank.renovacoes).toBe(1);
      expect(mp.renovacoes).toBe(0);
      expect(pagbank.cobrancas.map((c) => c.tokenAcesso)).toEqual(['novo']);
    });

    it('registrar: credenciais de outro provedor com o mesmo idConta não reservam a conexão', async () => {
      conectar('pagbank');

      expect(
        await completo().servico.registrar(ANA, novoPagamento('mercado_pago')),
      ).toBe(false);
      expect(pagamentos.pagamentos).toEqual([]);
      expect(
        await completo().servico.registrar(ANA, novoPagamento('pagbank')),
      ).toBe(true);
    });
  });

  describe('consulta e estorno (provedor do pagamento, E6-11)', () => {
    it.each<[ProvedorPix, ProvedorPix]>([
      ['mercado_pago', 'pagbank'],
      ['pagbank', 'mercado_pago'],
    ])(
      'pagamento do %s com a configuração em %s: consulta e estorna por ele',
      async (doPagamento, daConfiguracao) => {
        provedorDaConfiguracao = daConfiguracao;
        conectar(doPagamento);
        const { servico } = completo();
        const [usado, outro] =
          doPagamento === 'pagbank' ? [pagbank, mp] : [mp, pagbank];
        usado.aoConsultar = () =>
          Promise.resolve({ situacao: 'aprovado', valor: 3500 });

        const consulta = await servico.consultarNoProvedor(
          ANA,
          '555',
          doPagamento,
          'conta-1',
        );
        const estorno = await servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          doPagamento,
          'conta-1',
        );

        expect(consulta.tipo).toBe('consultado');
        expect(estorno).toEqual({ tipo: 'estornado' });
        expect(usado.consultas).toHaveLength(1);
        expect(usado.estornos.map((e) => e.chaveIdempotencia)).toEqual([
          'estorno-pag-1',
        ]);
        expect(outro.consultas).toEqual([]);
        expect(outro.estornos).toEqual([]);
      },
    );

    it('S5-2: credenciais de outro provedor com o mesmo idConta não servem: sem_credenciais, sem chamar ninguém', async () => {
      conectar('pagbank');
      const { servico } = completo();

      expect(
        await servico.consultarNoProvedor(
          ANA,
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).toEqual({ tipo: 'sem_credenciais' });
      expect(
        await servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).toEqual({ tipo: 'sem_credenciais' });
      expect(mp.consultas).toEqual([]);
      expect(pagbank.consultas).toEqual([]);
      expect(mp.estornos).toEqual([]);
      expect(pagbank.estornos).toEqual([]);
    });

    it('provedor do pagamento sem adaptador: lança ProvedorIndisponivel, para o job ser repetido', async () => {
      conectar('pagbank');

      await expect(
        montar(mp).servico.consultarNoProvedor(
          ANA,
          '555',
          'pagbank',
          'conta-1',
        ),
      ).rejects.toBeInstanceOf(ProvedorIndisponivel);
    });
  });
});
