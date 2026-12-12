import {
  configuracaoEntregaSchema,
  type FaixaDistancia,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ConfigurarEntrega } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/configurar-entrega.caso-de-uso';
import { ConfiguracaoEntregaLojaMemoria } from '../../../../../apoio/configuracao-entrega-loja.memoria';

const ANA = tenantIdDe('a'.repeat(24));
const BETO = tenantIdDe('b'.repeat(24));
const PONTO = { latitude: -23.55, longitude: -46.63 };
const FAIXAS: FaixaDistancia[] = [
  { tetoMetros: 1000, taxa: 300 },
  { tetoMetros: 2500, taxa: 500 },
];

describe('ConfigurarEntrega (modo, faixas e raio da loja, RF11)', () => {
  let lojas: ConfiguracaoEntregaLojaMemoria;
  let configurar: ConfigurarEntrega;

  beforeEach(() => {
    lojas = new ConfiguracaoEntregaLojaMemoria();
    lojas.registrar(ANA);
    lojas.registrar(BETO);
    configurar = new ConfigurarEntrega(lojas);
  });

  async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
    const erro: unknown = await promessa.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  }

  describe('obter', () => {
    it('loja nova: bairro, sem ponto, sem faixas e sem raio (p7)', async () => {
      const resposta = await configurar.obter(ANA);
      expect(configuracaoEntregaSchema.parse(resposta)).toEqual({
        modoEntrega: 'bairro',
        pontoLoja: null,
        faixas: [],
        raioMetros: null,
      });
    });

    it('o raio é o teto da última faixa', async () => {
      lojas.registrar(ANA, { faixas: FAIXAS, pontoLoja: PONTO });
      const resposta = await configurar.obter(ANA);
      expect(resposta.raioMetros).toBe(2500);
      expect(resposta.faixas).toEqual(FAIXAS);
      expect(resposta.pontoLoja).toEqual(PONTO);
    });

    it('loja que não existe mais: NAO_AUTENTICADO', async () => {
      const erro = await erroDe(configurar.obter(tenantIdDe('c'.repeat(24))));
      expect(erro.codigo).toBe('NAO_AUTENTICADO');
    });
  });

  describe('salvarFaixas (p14, p17)', () => {
    it('substitui a lista inteira e devolve o raio novo', async () => {
      await configurar.salvarFaixas(ANA, FAIXAS);
      const resposta = await configurar.salvarFaixas(ANA, [
        { tetoMetros: 500, taxa: 0 },
      ]);
      expect(resposta.faixas).toEqual([{ tetoMetros: 500, taxa: 0 }]);
      expect(resposta.raioMetros).toBe(500);
    });

    it('grava com o modo bairro ativo, sem mudar o modo', async () => {
      const resposta = await configurar.salvarFaixas(ANA, FAIXAS);
      expect(resposta.modoEntrega).toBe('bairro');
    });

    it('não toca a loja do outro tenant (RNF01)', async () => {
      await configurar.salvarFaixas(ANA, FAIXAS);
      expect((await configurar.obter(BETO)).faixas).toEqual([]);
    });
  });

  describe('definirModo (p2, p11, p14)', () => {
    it('raio sem ponto e sem faixa: MODO_RAIO_INCOMPLETO com dois detalhes e nada gravado', async () => {
      const erro = await erroDe(configurar.definirModo(ANA, 'raio'));
      expect(erro.codigo).toBe('MODO_RAIO_INCOMPLETO');
      expect(erro.detalhes.map((d) => d.campo)).toEqual([
        'pontoLoja',
        'faixas',
      ]);
      expect((await configurar.obter(ANA)).modoEntrega).toBe('bairro');
    });

    it('raio só sem ponto: um detalhe', async () => {
      lojas.registrar(ANA, { faixas: FAIXAS });
      const erro = await erroDe(configurar.definirModo(ANA, 'raio'));
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['pontoLoja']);
    });

    it('raio só sem faixa: um detalhe', async () => {
      lojas.registrar(ANA, { pontoLoja: PONTO });
      const erro = await erroDe(configurar.definirModo(ANA, 'raio'));
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['faixas']);
    });

    it('raio com tudo: ativa', async () => {
      lojas.registrar(ANA, { pontoLoja: PONTO, faixas: FAIXAS });
      const resposta = await configurar.definirModo(ANA, 'raio');
      expect(resposta.modoEntrega).toBe('raio');
      expect(resposta.raioMetros).toBe(2500);
    });

    it('voltar a bairro nunca apaga faixas nem ponto, e raio de novo vale (p14)', async () => {
      lojas.registrar(ANA, { pontoLoja: PONTO, faixas: FAIXAS });
      await configurar.definirModo(ANA, 'raio');
      const bairro = await configurar.definirModo(ANA, 'bairro');
      expect(bairro).toMatchObject({
        modoEntrega: 'bairro',
        pontoLoja: PONTO,
        faixas: FAIXAS,
      });
      const raio = await configurar.definirModo(ANA, 'raio');
      expect(raio.modoEntrega).toBe('raio');
    });

    it('bairro é sempre aceito, mesmo sem nada configurado', async () => {
      const resposta = await configurar.definirModo(ANA, 'bairro');
      expect(resposta.modoEntrega).toBe('bairro');
    });

    it('loja que não existe mais: NAO_AUTENTICADO', async () => {
      const erro = await erroDe(
        configurar.definirModo(tenantIdDe('c'.repeat(24)), 'bairro'),
      );
      expect(erro.codigo).toBe('NAO_AUTENTICADO');
    });
  });
});
