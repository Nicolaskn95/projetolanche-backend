/**
 * npm run test:desempenho (B62, RNF11). Le URL_AMBIENTE_MEDICAO, TELEFONES_TESTE_CARGA e DOMINIOS_PRODUCAO do
 * ambiente; REDIS_URL_MEDICAO e CARGA_* sao opcionais. Nao grava nenhum numero em arquivo.
 */
import { setTimeout as dormir } from 'node:timers/promises';

import { criarChamar } from './cliente-api';
import { lerConfiguracaoCarga } from './configuracao';
import { estadoDoContainerDocker } from './evolution';
import { executarCarga } from './executar';
import { conectarPainel } from './painel';
import { conectarSondaRedis } from './redis';
import { formatarRelatorio } from './relatorio';

async function principal(): Promise<number> {
  const lida = lerConfiguracaoCarga(process.env);
  if (!lida.ok) {
    console.error(`Recusado: ${lida.motivo}`);
    return 2;
  }
  const { configuracao } = lida;
  const sonda = configuracao.urlRedis
    ? conectarSondaRedis(configuracao.urlRedis)
    : null;
  try {
    const resultado = await executarCarga(configuracao, {
      chamar: criarChamar(configuracao.urlApi),
      estadoEvolution: estadoDoContainerDocker,
      conectarPainel: (loja, aoReceber) =>
        conectarPainel(configuracao.urlApi, () => loja.tokenAcesso, aoReceber),
      sondaRedis: sonda,
      dormir: (ms) => dormir(ms).then(() => undefined),
      agora: () => performance.now(),
      registrar: (m) => console.log(m),
      proxiesInformados: process.env.QUANTIDADE_PROXIES_CONFIAVEIS,
    });
    if ('abortado' in resultado) {
      console.error(`Parado antes da carga: ${resultado.abortado}`);
      return 3;
    }
    console.log(formatarRelatorio(resultado.relatorio));
    const { aprovado } = resultado.relatorio;
    return aprovado.criacao && aprovado.painel && aprovado.semErros ? 0 : 1;
  } finally {
    await sonda?.fechar();
  }
}

void principal().then((codigo) => process.exit(codigo));
