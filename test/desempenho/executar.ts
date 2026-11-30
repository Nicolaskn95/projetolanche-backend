import { avaliarConexoes, type InfoRedis } from './redis-info';
import type { Chamar } from './cliente-api';
import type { ConfiguracaoCarga } from './configuracao';
import { CorrelacaoPedidos } from './correlacao';
import { conferirEvolutionParada, type EstadoContainer } from './evolution';
import { instantesDeDisparo, resumir, type ResumoTempos } from './estatistica';
import { conferirLimitePorIp } from './limite-ip';
import type { PainelAberto } from './painel';
import { montarPedido } from './pedido-carga';
import { prepararLoja, type LojaCarga } from './preparar-lojas';
import type { EstadoFila, SondaRedis } from './redis';

export const META_CRIACAO_MS = 1000;
export const META_PAINEL_MS = 2000;
const LIMITE_CONEXOES_REDIS_GRATIS = 30;
const ESPERA_FINAL_EVENTOS_MS = 5000;
const INTERVALO_AMOSTRA_REDIS_MS = 30_000;

export interface DependenciasCarga {
  chamar: Chamar;
  estadoEvolution: () => Promise<EstadoContainer>;
  conectarPainel: (
    loja: LojaCarga,
    aoReceber: (numero: number, instante: number) => void,
  ) => PainelAberto;
  sondaRedis: SondaRedis | null;
  dormir: (ms: number) => Promise<void>;
  agora: () => number;
  registrar: (mensagem: string) => void;
  /** Valor de QUANTIDADE_PROXIES_CONFIAVEIS informado a esta maquina, so para a mensagem de parada. */
  proxiesInformados?: string;
  /** Espera depois do ultimo pedido, para os ultimos pedido:recebido chegarem (padrao 5 s). */
  esperaFinalMs?: number;
}

export interface RelatorioCarga {
  lojas: string[];
  criacao: ResumoTempos;
  painel: ResumoTempos;
  erros: { criacao: Record<string, number>; semEvento: number };
  redis: {
    conexoesMaximas: number;
    resumoConexoes: string;
    memoriaMaximaUsadaBytes: number;
    memoriaPicoBytes: number;
    recusadas: number;
  } | null;
  fila: EstadoFila | null;
  aprovado: { criacao: boolean; painel: boolean; semErros: boolean };
}

export type ResultadoCarga =
  { abortado: string } | { relatorio: RelatorioCarga };

function agruparErros(codigos: string[]): Record<string, number> {
  const contagem: Record<string, number> = {};
  for (const codigo of codigos) contagem[codigo] = (contagem[codigo] ?? 0) + 1;
  return contagem;
}

const ipAleatorio = () => `203.0.113.${1 + Math.floor(Math.random() * 254)}`;
const ipDoCliente = (i: number) =>
  `10.${(i >> 8) & 255}.${i & 255}.${(i % 250) + 1}`;

async function conferirAntes(
  config: ConfiguracaoCarga,
  deps: DependenciasCarga,
): Promise<string | null> {
  const evolution = await conferirEvolutionParada(deps.estadoEvolution);
  if (!evolution.ok) return evolution.motivo;
  await deps.chamar('GET', '/api/saude'); // acorda o plano gratis; fora da conta
  const antes = new Set<string>();
  const ipA = ipAleatorio();
  let ipB = ipAleatorio();
  while (ipB === ipA || antes.has(ipB)) ipB = ipAleatorio();
  const limite = await conferirLimitePorIp(
    async (ip) =>
      (
        await deps.chamar(
          'POST',
          '/api/publico/lojas/verificacao-limite-ip/pedidos',
          { ip, corpo: {} },
        )
      ).status,
    ipA,
    ipB,
  );
  if (limite === 'dividem') {
    return `Dois X-Forwarded-For diferentes dividem o limite por IP. QUANTIDADE_PROXIES_CONFIAVEIS em uso: ${deps.proxiesInformados ?? 'nao informado a este script (veja o ambiente medido)'}. Ajuste e rode de novo.`;
  }
  if (limite === 'sem-limite-observado')
    return 'Nao foi possivel observar o limite por IP de rotaCriarPedido; a conferencia nao vale.';
  return null;
}

function agendarRenovacao(
  deps: DependenciasCarga,
  lojas: LojaCarga[],
): () => void {
  const temporizadores = lojas.map((loja) =>
    setInterval(() => {
      void renovar(deps, loja);
    }, loja.validadeSegundos * 700),
  );
  return () => temporizadores.forEach(clearInterval);
}

async function renovar(
  deps: DependenciasCarga,
  loja: LojaCarga,
): Promise<void> {
  const r = await deps.chamar('POST', '/api/autenticacao/entrar', {
    ip: ipAleatorio(),
    corpo: { email: loja.email, senha: loja.senha },
  });
  const corpo = r.corpo as { tokenAcesso?: string } | null;
  if (r.status === 200 && corpo?.tokenAcesso)
    loja.tokenAcesso = corpo.tokenAcesso;
}

class AmostrasRedis {
  conexoes = 0;
  memoria = 0;
  pico = 0;
  recusadas = 0;
  constructor(private readonly sonda: SondaRedis) {}
  async coletar(): Promise<void> {
    const i: InfoRedis = await this.sonda.info();
    this.conexoes = Math.max(this.conexoes, i.conexoes);
    this.memoria = Math.max(this.memoria, i.memoriaUsadaBytes);
    this.pico = Math.max(this.pico, i.memoriaPicoBytes);
    this.recusadas = Math.max(this.recusadas, i.conexoesRecusadas);
  }
}

export async function executarCarga(
  config: ConfiguracaoCarga,
  deps: DependenciasCarga,
): Promise<ResultadoCarga> {
  const motivo = await conferirAntes(config, deps);
  if (motivo !== null) return { abortado: motivo };

  const rodada = Date.now().toString(36);
  const lojas: LojaCarga[] = [];
  for (let i = 0; i < config.quantidadeLojas; i += 1) {
    lojas.push(
      await prepararLoja(deps.chamar, {
        rodada,
        indice: i,
        telefone: config.telefones[i % config.telefones.length],
        ip: ipAleatorio(),
      }),
    );
  }
  deps.registrar(
    `Lojas de teste criadas: ${lojas.map((l) => l.slug).join(', ')}`,
  );

  const correlacao = new CorrelacaoPedidos();
  const paineis = lojas.map((loja) =>
    deps.conectarPainel(loja, (numero, instante) =>
      correlacao.eventoRecebido(`${loja.slug}#${numero}`, instante),
    ),
  );
  const pararRenovacao = agendarRenovacao(deps, lojas);
  const redis =
    deps.sondaRedis === null ? null : new AmostrasRedis(deps.sondaRedis);
  await redis?.coletar();
  await deps.dormir(1000); // deixa os sockets conectarem

  const duracoes: number[] = [];
  const codigosErro: string[] = [];
  const instantes = instantesDeDisparo(config.pedidosPorMinuto, config.minutos);
  const inicio = deps.agora();
  let ultimaAmostra = inicio;
  const voos: Promise<void>[] = [];
  for (let i = 0; i < instantes.length; i += 1) {
    const espera = inicio + instantes[i] - deps.agora();
    if (espera > 0) await deps.dormir(espera);
    if (redis && deps.agora() - ultimaAmostra >= INTERVALO_AMOSTRA_REDIS_MS) {
      ultimaAmostra = deps.agora();
      voos.push(redis.coletar());
    }
    const loja = lojas[i % lojas.length];
    voos.push(
      deps
        .chamar('POST', `/api/publico/lojas/${loja.slug}/pedidos`, {
          ip: ipDoCliente(i),
          corpo: montarPedido({
            indice: i,
            produto: loja.produto,
            zona: loja.zona,
            telefones: config.telefones,
          }),
        })
        .then((r) => {
          const corpo = r.corpo as { numero?: number; codigo?: string } | null;
          if (r.status === 201 && typeof corpo?.numero === 'number') {
            duracoes.push(r.ms);
            correlacao.respostaRecebida(
              `${loja.slug}#${corpo.numero}`,
              r.chegouEm,
            );
          } else {
            codigosErro.push(corpo?.codigo ?? `HTTP_${r.status}`);
          }
        })
        .catch(() => {
          codigosErro.push('REDE');
        }),
    );
  }
  await Promise.all(voos);
  await deps.dormir(deps.esperaFinalMs ?? ESPERA_FINAL_EVENTOS_MS);

  await redis?.coletar();
  const fila = deps.sondaRedis ? await deps.sondaRedis.fila() : null;
  pararRenovacao();
  paineis.forEach((p) => p.fechar());

  const criacao = resumir(duracoes);
  const painel = resumir(correlacao.tempos());
  const semEvento = correlacao.semEvento().length;
  return {
    relatorio: {
      lojas: lojas.map((l) => l.slug),
      criacao,
      painel,
      erros: { criacao: agruparErros(codigosErro), semEvento },
      redis: redis && {
        conexoesMaximas: redis.conexoes,
        resumoConexoes: avaliarConexoes(
          redis.conexoes,
          LIMITE_CONEXOES_REDIS_GRATIS,
        ),
        memoriaMaximaUsadaBytes: redis.memoria,
        memoriaPicoBytes: redis.pico,
        recusadas: redis.recusadas,
      },
      fila,
      aprovado: {
        criacao: criacao.p95 !== null && criacao.p95 <= META_CRIACAO_MS,
        painel: painel.p95 !== null && painel.p95 <= META_PAINEL_MS,
        semErros: codigosErro.length === 0 && semEvento === 0,
      },
    },
  };
}
