import {
  META_CRIACAO_MS,
  META_PAINEL_MS,
  type RelatorioCarga,
} from './executar';
import type { ResumoTempos } from './estatistica';

const ms = (v: number | null) =>
  v === null ? 'sem amostras' : `${Math.round(v)} ms`;
const linha = (nome: string, r: ResumoTempos, meta: number, ok: boolean) =>
  `${nome}: n=${r.quantidade} p50=${ms(r.p50)} p95=${ms(r.p95)} max=${ms(r.maximo)} (meta p95 ate ${meta} ms) ${ok ? 'APROVADO' : 'REPROVADO'}`;
const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

export function formatarRelatorio(r: RelatorioCarga): string {
  const linhas = [
    `Lojas de teste: ${r.lojas.join(', ')}`,
    linha(
      'Criacao do pedido (rotaCriarPedido)',
      r.criacao,
      META_CRIACAO_MS,
      r.aprovado.criacao,
    ),
    linha(
      'Resposta ate pedido:recebido no painel',
      r.painel,
      META_PAINEL_MS,
      r.aprovado.painel,
    ),
    `Erros na criacao: ${JSON.stringify(r.erros.criacao)}; pedidos sem pedido:recebido: ${r.erros.semEvento}`,
  ];
  linhas.push(
    r.redis
      ? `Redis: ${r.redis.resumoConexoes} (maximo visto, ja com a sonda do script); memoria usada ate ${mb(r.redis.memoriaMaximaUsadaBytes)}, pico ${mb(r.redis.memoriaPicoBytes)}; conexoes recusadas ${r.redis.recusadas}`
      : 'Redis: nao medido (defina REDIS_URL_MEDICAO)',
  );
  linhas.push(
    r.fila
      ? `Fila envio-whatsapp: ${JSON.stringify(r.fila)}`
      : 'Fila envio-whatsapp: nao medida (defina REDIS_URL_MEDICAO)',
  );
  return linhas.join('\n');
}
