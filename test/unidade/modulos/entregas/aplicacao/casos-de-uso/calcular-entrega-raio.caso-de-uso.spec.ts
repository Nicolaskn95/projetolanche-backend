import { calculoEntregaRaioSchema } from '../../../../../../src/contratos';
import { linhaRetaMetros } from '../../../../../../src/modulos/entregas/dominio/calculo-raio';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  CalcularEntregaRaio,
  paraCalculoPublico,
} from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/calcular-entrega-raio.caso-de-uso';
import { ConfiguracaoEntregaLojaMemoria } from '../../../../../apoio/configuracao-entrega-loja.memoria';
import { MedicaoRotaFalsa } from '../../../../../apoio/medicao-rota.falsa';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';

// Pontos públicos de São Paulo: Praça da Sé (loja) e Avenida Paulista (a cerca de 2,6 km em linha reta).
const SE = { latitude: -23.55052, longitude: -46.63331 };
const PAULISTA = { latitude: -23.56135, longitude: -46.65591 };
const LONGE = { latitude: -23.0, longitude: -46.63331 };
const FAIXAS = [
  { tetoMetros: 3000, taxa: 400 },
  { tetoMetros: 5000, taxa: 800 },
];

describe('CalcularEntregaRaio (RF05, RF20; p4, p9, p10, p15, p22, S6-9)', () => {
  let lojas: ResolucaoTenantMemoria;
  let configuracao: ConfiguracaoEntregaLojaMemoria;
  let medicao: MedicaoRotaFalsa;
  let calculo: CalcularEntregaRaio;

  beforeEach(() => {
    lojas = new ResolucaoTenantMemoria();
    configuracao = new ConfiguracaoEntregaLojaMemoria();
    medicao = new MedicaoRotaFalsa();
    calculo = new CalcularEntregaRaio(lojas, configuracao, medicao, 1.3);
    configuracao.registrar(lojas.cadastrar('ana', 'a'.repeat(24)), {
      modoEntrega: 'raio',
      pontoLoja: SE,
      faixas: FAIXAS,
    });
  });

  async function codigoDe(promessa: Promise<unknown>): Promise<string> {
    const erro: unknown = await promessa.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return (erro as ErroAplicacao).codigo;
  }

  it('rota medida na faixa: devolve a taxa, a distância, o teto e a origem "rota"', async () => {
    medicao.metros = 2999.6;

    const resultado = await calculo.calcular('ana', PAULISTA);

    expect(resultado).toEqual({
      situacao: 'atendido',
      taxa: 400,
      distanciaMetros: 3000,
      faixaTetoMetros: 3000,
      origemMedicao: 'rota',
    });
  });

  it('distância igual ao teto fica na faixa; 1 m acima, na seguinte (p15)', async () => {
    medicao.metros = 3000;
    expect(await calculo.calcular('ana', PAULISTA)).toMatchObject({
      taxa: 400,
    });
    medicao.metros = 3001;
    expect(await calculo.calcular('ana', PAULISTA)).toMatchObject({
      taxa: 800,
      faixaTetoMetros: 5000,
    });
  });

  it('distância igual ao raio atende; acima, fora do raio (p22)', async () => {
    medicao.metros = 5000;
    expect(await calculo.calcular('ana', PAULISTA)).toMatchObject({
      situacao: 'atendido',
      taxa: 800,
    });
    medicao.metros = 5001;
    expect(await calculo.calcular('ana', PAULISTA)).toEqual({
      situacao: 'fora_do_raio',
    });
  });

  it('linha reta acima do raio: fora, sem chamar a porta de rotas (S6-9)', async () => {
    medicao.metros = 100;

    expect(await calculo.calcular('ana', LONGE)).toEqual({
      situacao: 'fora_do_raio',
    });
    expect(medicao.chamadas).toBe(0);
  });

  it('rota indisponível: Estimativa por contingência, linha reta × fator (p9, p10)', async () => {
    medicao.metros = null;

    const resultado = await calculo.calcular('ana', PAULISTA);

    expect(resultado).toMatchObject({
      situacao: 'atendido',
      origemMedicao: 'contingencia',
    });
    // linha reta ~2,6 km × 1,3 ~3,4 km: cai na segunda faixa, que a rota (sem fator) deixaria na primeira.
    expect(resultado).toMatchObject({ taxa: 800, faixaTetoMetros: 5000 });
    expect(medicao.chamadas).toBe(1);
  });

  it('a contingência também pode jogar o ponto para fora do raio', async () => {
    medicao.metros = null;
    configuracao.registrar(lojas.cadastrar('bia', 'b'.repeat(24)), {
      modoEntrega: 'raio',
      pontoLoja: SE,
      faixas: [{ tetoMetros: 3000, taxa: 400 }],
    });

    expect(await calculo.calcular('bia', PAULISTA)).toEqual({
      situacao: 'fora_do_raio',
    });
  });

  it('o resultado da rota cabe no contrato público (só situação e taxa)', async () => {
    medicao.metros = 2000;
    const { situacao, taxa } = (await calculo.calcular('ana', PAULISTA)) as {
      situacao: 'atendido';
      taxa: number;
    };
    expect(calculoEntregaRaioSchema.parse({ situacao, taxa })).toEqual({
      situacao: 'atendido',
      taxa: 400,
    });
  });

  it('loja no modo bairro: MODO_ENTREGA_DIFERENTE, sem chamar a porta', async () => {
    configuracao.registrar(lojas.cadastrar('beto', 'c'.repeat(24)));

    expect(await codigoDe(calculo.calcular('beto', PAULISTA))).toBe(
      'MODO_ENTREGA_DIFERENTE',
    );
    expect(medicao.chamadas).toBe(0);
  });

  it('loja no modo raio sem ponto gravado: MODO_ENTREGA_DIFERENTE', async () => {
    configuracao.registrar(lojas.cadastrar('cris', 'd'.repeat(24)), {
      modoEntrega: 'raio',
      faixas: FAIXAS,
    });

    expect(await codigoDe(calculo.calcular('cris', PAULISTA))).toBe(
      'MODO_ENTREGA_DIFERENTE',
    );
  });

  it('linha reta igual ao raio ainda atende; sem faixa nenhuma, fora (p22)', async () => {
    const raio = Math.round(linhaRetaMetros(SE, PAULISTA));
    configuracao.registrar(lojas.cadastrar('dani', 'e'.repeat(24)), {
      modoEntrega: 'raio',
      pontoLoja: SE,
      faixas: [{ tetoMetros: raio, taxa: 250 }],
    });
    medicao.metros = raio;
    expect(await calculo.calcular('dani', PAULISTA)).toMatchObject({
      situacao: 'atendido',
      taxa: 250,
    });

    const vazia = lojas.cadastrar('edu', 'f'.repeat(24));
    configuracao.registrar(vazia, { modoEntrega: 'raio', pontoLoja: SE });
    expect(await calculo.calcular('edu', PAULISTA)).toEqual({
      situacao: 'fora_do_raio',
    });
  });

  it('rota que mede 0 m vale como rota (não vira contingência)', async () => {
    medicao.metros = 0;

    expect(await calculo.calcular('ana', PAULISTA)).toEqual({
      situacao: 'atendido',
      taxa: 400,
      distanciaMetros: 0,
      faixaTetoMetros: 3000,
      origemMedicao: 'rota',
    });
  });

  it('loja do slug sem configuração gravada (removida): MODO_ENTREGA_DIFERENTE', async () => {
    lojas.cadastrar('fantasma', '9'.repeat(24));

    expect(await codigoDe(calculo.calcular('fantasma', PAULISTA))).toBe(
      'MODO_ENTREGA_DIFERENTE',
    );
  });

  it('paraCalculoPublico expõe só situação e taxa', () => {
    expect(
      paraCalculoPublico({
        situacao: 'atendido',
        taxa: 400,
        distanciaMetros: 10,
        faixaTetoMetros: 3000,
        origemMedicao: 'rota',
      }),
    ).toEqual({ situacao: 'atendido', taxa: 400 });
    expect(paraCalculoPublico({ situacao: 'fora_do_raio' })).toEqual({
      situacao: 'fora_do_raio',
    });
  });

  it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
    expect(await codigoDe(calculo.calcular('ninguem', PAULISTA))).toBe(
      'LOJA_NAO_ENCONTRADA',
    );
  });
});
