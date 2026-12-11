import { CifradorAesGcm } from '../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ConcluirConexaoProvedorPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/concluir-conexao-provedor-pix.caso-de-uso';
import { IniciarConexaoProvedorPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/iniciar-conexao-provedor-pix.caso-de-uso';
import type { ConfiguracaoPixParaCheckout } from '../../../../../src/modulos/pagamentos/aplicacao/portas/configuracao-pix-para-checkout.porta';
import {
  CodigoRecusado,
  ProvedorIndisponivel,
} from '../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { CONFIGURACAO_TESTE } from '../../../../apoio/configuracao-teste';
import { catalogoCom } from '../../../../apoio/catalogo-provedores-pix';
import { ProvedorPixFalso } from '../../../../apoio/provedor-pix.falso';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioEstadosConexaoPixMemoria } from '../../../../apoio/repositorio-estados-conexao-pix.memoria';
import {
  CONEXAO_PIX_DE_TESTE,
  RepositorioLojasMemoria,
} from '../../../../apoio/repositorio-lojas.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const URL_RETORNO = 'http://localhost:3000/painel/pagamentos/retorno';
const MINUTO = 60_000;

describe('conexão OAuth com o provedor PIX (RF29, seção 11.15)', () => {
  let estados: RepositorioEstadosConexaoPixMemoria;
  let lojas: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let relogio: RelogioFixo;
  let cifrador: CifradorAesGcm;
  let sorteados: string[];
  let iniciar: IniciarConexaoProvedorPix;
  let concluir: ConcluirConexaoProvedorPix;
  let configuracao: ConfiguracaoPixParaCheckout;
  let plataformaLigada: boolean;

  const estadoDaUrl = (url: string) => new URL(url).searchParams.get('state')!;
  const erroDe = (promessa: Promise<unknown>) =>
    promessa.then(
      () => undefined,
      (erro: unknown) => erro,
    );

  beforeEach(() => {
    plataformaLigada = true;
    configuracao = {
      obter: () =>
        Promise.resolve({
          ativo: plataformaLigada,
          provedor: 'mercado_pago',
          exigeCpfPagador: false,
        }),
    };
    estados = new RepositorioEstadosConexaoPixMemoria();
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [ANA, BETO].map((id) => ({ id }) as never);
    provedor = new ProvedorPixFalso();
    relogio = new RelogioFixo();
    cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    sorteados = ['estado-a', 'estado-b'];
    iniciar = new IniciarConexaoProvedorPix(
      estados,
      { gerar: () => sorteados.shift()! },
      catalogoCom(provedor),
      relogio,
      URL_RETORNO,
      configuracao,
    );
    concluir = new ConcluirConexaoProvedorPix(
      estados,
      catalogoCom(provedor),
      lojas,
      cifrador,
      relogio,
      URL_RETORNO,
      configuracao,
    );
  });

  describe('iniciar', () => {
    it('devolve a página de autorização com o estado gerado e a URL de retorno', async () => {
      const { urlAutorizacao } = await iniciar.executar(ANA);

      const url = new URL(urlAutorizacao);
      expect(url.searchParams.get('state')).toBe('estado-a');
      expect(url.searchParams.get('redirect_uri')).toBe(URL_RETORNO);
    });

    it('grava o estado para a loja da sessão, com validade de 10 minutos', async () => {
      await iniciar.executar(ANA);

      expect(estados.estados).toEqual([
        {
          tenantId: ANA,
          estado: 'estado-a',
          provedor: 'mercado_pago',
          expiraEm: new Date(relogio.agora().getTime() + 10 * MINUTO),
        },
      ]);
    });
  });

  describe('com o PIX da plataforma desligado (E6-11 (a))', () => {
    it('iniciar responde PIX_DESATIVADO_PLATAFORMA sem gravar estado', async () => {
      plataformaLigada = false;

      const erro = await erroDe(iniciar.executar(ANA));

      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect((erro as ErroAplicacao).codigo).toBe('PIX_DESATIVADO_PLATAFORMA');
      expect(estados.estados).toEqual([]);
    });

    it('concluir responde PIX_DESATIVADO_PLATAFORMA sem chamar o provedor, sem consumir o estado e sem gravar', async () => {
      const estado = estadoDaUrl((await iniciar.executar(ANA)).urlAutorizacao);
      plataformaLigada = false;

      const erro = await erroDe(
        concluir.executar(ANA, { codigo: 'cod', estado }),
      );

      expect((erro as ErroAplicacao).codigo).toBe('PIX_DESATIVADO_PLATAFORMA');
      expect(provedor.codigosTrocados).toEqual([]);
      expect(estados.estados).toHaveLength(1);
      expect(await lojas.obter(ANA)).toBeNull();
    });
  });

  describe('concluir', () => {
    async function comecar(tenantId = ANA): Promise<string> {
      return estadoDaUrl((await iniciar.executar(tenantId)).urlAutorizacao);
    }

    it('com estado da loja: troca o código com a URL de retorno, grava a conexão e devolve conectado', async () => {
      const estado = await comecar();

      const resposta = await concluir.executar(ANA, { codigo: 'cod', estado });

      expect(provedor.codigosTrocados).toEqual([
        { codigo: 'cod', urlRetorno: URL_RETORNO },
      ]);
      expect(resposta).toEqual({
        situacao: 'conectado',
        provedor: 'mercado_pago',
        conectadoEm: relogio.agora().toISOString(),
      });
      const gravada = (await lojas.obter(ANA))!;
      expect(gravada).toMatchObject({
        provedor: 'mercado_pago',
        idConta: 'conta-1',
        conectadoEm: relogio.agora(),
        credenciaisRecusadasEm: null,
        expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      });
    });

    it('grava os tokens cifrados (RNF08): o texto gravado não é o token e decifra para ele', async () => {
      const estado = await comecar();

      await concluir.executar(ANA, { codigo: 'cod', estado });

      const gravada = (await lojas.obter(ANA))!;
      expect(JSON.stringify(gravada)).not.toContain('acesso-novo');
      expect(JSON.stringify(gravada)).not.toContain('renovacao-nova');
      expect(cifrador.decifrar(gravada.tokenAcessoCifrado)).toBe('acesso-novo');
      expect(cifrador.decifrar(gravada.tokenRenovacaoCifrado)).toBe(
        'renovacao-nova',
      );
    });

    it('reconexão: substitui a conexão anterior e limpa credenciaisRecusadasEm', async () => {
      lojas.conectarPix(ANA, {
        ...CONEXAO_PIX_DE_TESTE,
        idConta: 'conta-antiga',
        credenciaisRecusadasEm: new Date('2026-11-20T00:00:00.000Z'),
      });
      const estado = await comecar();

      const resposta = await concluir.executar(ANA, { codigo: 'cod', estado });

      expect(resposta.situacao).toBe('conectado');
      expect(await lojas.obter(ANA)).toMatchObject({
        idConta: 'conta-1',
        credenciaisRecusadasEm: null,
      });
    });

    it('estado gerado para outra loja: ESTADO_CONEXAO_INVALIDO, sem tocar nas duas lojas nem gastar o estado', async () => {
      const estado = await comecar(ANA);

      const erro = await erroDe(
        concluir.executar(BETO, { codigo: 'cod', estado }),
      );

      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect(erro).toMatchObject({ codigo: 'ESTADO_CONEXAO_INVALIDO' });
      expect(provedor.codigosTrocados).toEqual([]);
      expect(await lojas.obter(ANA)).toBeNull();
      expect(await lojas.obter(BETO)).toBeNull();
      expect(
        (await concluir.executar(ANA, { codigo: 'cod', estado })).situacao,
      ).toBe('conectado');
    });

    it('estado vencido (10 minutos), já usado ou inventado: ESTADO_CONEXAO_INVALIDO', async () => {
      const vencido = await comecar();
      relogio.avancar(10 * MINUTO);
      const usado = await comecar();
      await concluir.executar(ANA, { codigo: 'cod', estado: usado });

      for (const estado of [vencido, usado, 'inventado']) {
        expect(
          await erroDe(concluir.executar(ANA, { codigo: 'cod', estado })),
        ).toMatchObject({ codigo: 'ESTADO_CONEXAO_INVALIDO' });
      }
    });

    it('estado a um instante de vencer ainda vale', async () => {
      const estado = await comecar();
      relogio.avancar(10 * MINUTO - 1);

      expect(
        (await concluir.executar(ANA, { codigo: 'cod', estado })).situacao,
      ).toBe('conectado');
    });

    it('código recusado pelo provedor: CONEXAO_PIX_RECUSADA, loja intacta e estado gasto', async () => {
      lojas.conectarPix(ANA, CONEXAO_PIX_DE_TESTE);
      provedor.aoTrocarCodigo = () => Promise.reject(new CodigoRecusado());
      const estado = await comecar();

      expect(
        await erroDe(concluir.executar(ANA, { codigo: 'ruim', estado })),
      ).toMatchObject({ codigo: 'CONEXAO_PIX_RECUSADA' });
      expect(await lojas.obter(ANA)).toEqual(CONEXAO_PIX_DE_TESTE);
      expect(
        await erroDe(concluir.executar(ANA, { codigo: 'ruim', estado })),
      ).toMatchObject({ codigo: 'ESTADO_CONEXAO_INVALIDO' });
    });

    it('provedor fora do ar: PROVEDOR_PIX_INDISPONIVEL, loja intacta e estado gasto', async () => {
      provedor.aoTrocarCodigo = () =>
        Promise.reject(new ProvedorIndisponivel());
      const estado = await comecar();

      expect(
        await erroDe(concluir.executar(ANA, { codigo: 'cod', estado })),
      ).toMatchObject({ codigo: 'PROVEDOR_PIX_INDISPONIVEL' });
      expect(await lojas.obter(ANA)).toBeNull();
      expect(
        await erroDe(concluir.executar(ANA, { codigo: 'cod', estado })),
      ).toMatchObject({ codigo: 'ESTADO_CONEXAO_INVALIDO' });
    });

    it('falha que não é do provedor segue como está, sem virar erro de negócio', async () => {
      const defeito = new Error('defeito');
      provedor.aoTrocarCodigo = () => Promise.reject(defeito);
      const estado = await comecar();

      expect(
        await erroDe(concluir.executar(ANA, { codigo: 'cod', estado })),
      ).toBe(defeito);
    });
  });
});
