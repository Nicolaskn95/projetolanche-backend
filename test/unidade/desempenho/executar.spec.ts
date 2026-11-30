import { criarChamar } from '../../desempenho/cliente-api';
import type { ConfiguracaoCarga } from '../../desempenho/configuracao';
import {
  executarCarga,
  type DependenciasCarga,
} from '../../desempenho/executar';
import { conectarPainel } from '../../desempenho/painel';
import { formatarRelatorio } from '../../desempenho/relatorio';
import {
  subirBrinquedo,
  type Brinquedo,
  type OpcoesBrinquedo,
} from '../../desempenho/servidor-brinquedo';

const motivoAbortado = (r: object) =>
  'abortado' in r ? String(r.abortado) : '';
const dormirReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Servidor de brinquedo local: nenhum pedido de verdade, nenhum numero real, nenhuma rede externa.
describe('executarCarga contra o servidor de brinquedo', () => {
  let brinquedo: Brinquedo | null = null;
  afterEach(async () => {
    await brinquedo?.fechar();
    brinquedo = null;
  });

  async function rodar(
    opcoes: OpcoesBrinquedo,
    extras: Partial<DependenciasCarga> = {},
  ) {
    brinquedo = await subirBrinquedo(opcoes);
    const url = brinquedo.url;
    const config: ConfiguracaoCarga = {
      urlApi: url,
      telefones: ['1130000001'],
      urlRedis: null,
      pedidosPorMinuto: 600,
      minutos: 0.02,
      quantidadeLojas: 2,
    };
    const deps: DependenciasCarga = {
      chamar: criarChamar(url),
      estadoEvolution: () => Promise.resolve('parado'),
      conectarPainel: (loja, aoReceber) =>
        conectarPainel(url, () => loja.tokenAcesso, aoReceber),
      sondaRedis: null,
      dormir: dormirReal,
      agora: () => performance.now(),
      registrar: () => undefined,
      esperaFinalMs: 300,
      ...extras,
    };
    return executarCarga(config, deps);
  }

  it('mede criacao e pedido:recebido de todos os pedidos e aprova quando dentro das metas', async () => {
    const resultado = await rodar({});
    if ('abortado' in resultado) throw new Error(resultado.abortado);
    const { relatorio } = resultado;
    expect(relatorio.criacao.quantidade).toBe(12);
    expect(relatorio.painel.quantidade).toBe(12);
    expect(relatorio.erros).toEqual({ criacao: {}, semEvento: 0 });
    expect(relatorio.aprovado).toEqual({
      criacao: true,
      painel: true,
      semErros: true,
    });
    expect(relatorio.painel.p50).toBeGreaterThanOrEqual(15);
    expect(brinquedo?.pedidosCriados).toHaveLength(12);
    expect(formatarRelatorio(relatorio)).toContain('Redis: nao medido');
  }, 20_000);

  it('reprova e conta como erro o pedido sem pedido:recebido', async () => {
    const resultado = await rodar({ semEvento: true });
    if ('abortado' in resultado) throw new Error(resultado.abortado);
    expect(resultado.relatorio.erros.semEvento).toBe(12);
    expect(resultado.relatorio.aprovado).toMatchObject({
      painel: false,
      semErros: false,
    });
  }, 20_000);

  it('para antes de qualquer pedido se a Evolution esta rodando', async () => {
    const resultado = await rodar(
      {},
      { estadoEvolution: () => Promise.resolve('rodando') },
    );
    expect(motivoAbortado(resultado)).toContain('Evolution API esta rodando');
    expect(brinquedo?.pedidosCriados).toEqual([]);
  });

  it('para antes de qualquer pedido se os X-Forwarded-For dividem o limite, e diz o valor em uso', async () => {
    const resultado = await rodar(
      { confiaNoXForwardedFor: false },
      { proxiesInformados: '1' },
    );
    expect(motivoAbortado(resultado)).toContain(
      'QUANTIDADE_PROXIES_CONFIAVEIS em uso: 1',
    );
    expect(brinquedo?.pedidosCriados).toEqual([]);
  });

  it('com o valor nao informado, a parada diz isso em vez de inventar', async () => {
    const resultado = await rodar({ confiaNoXForwardedFor: false });
    expect(motivoAbortado(resultado)).toContain('nao informado a este script');
  });

  it('mede conexoes, memoria e fila do Redis quando ha sonda', async () => {
    const sondaRedis = {
      info: () =>
        Promise.resolve({
          conexoes: 27,
          conexoesRecusadas: 0,
          memoriaUsadaBytes: 2_097_152,
          memoriaPicoBytes: 3_145_728,
          memoriaMaximaBytes: 31_457_280,
        }),
      fila: () =>
        Promise.resolve({
          esperando: 12,
          atrasados: 0,
          falhos: 0,
          concluidos: 0,
        }),
      fechar: () => Promise.resolve(),
    };
    const resultado = await rodar({}, { sondaRedis });
    if ('abortado' in resultado) throw new Error(resultado.abortado);
    const texto = formatarRelatorio(resultado.relatorio);
    expect(texto).toContain('Redis: 27 de 30 conexoes (restam 3)');
    expect(texto).toContain('memoria usada ate 2.0 MB, pico 3.0 MB');
    expect(texto).toContain(
      'Fila envio-whatsapp: {"esperando":12,"atrasados":0,"falhos":0,"concluidos":0}',
    );
  }, 20_000);
});
