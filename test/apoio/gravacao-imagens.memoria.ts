import { GravacaoImagens } from '../../src/compartilhado/imagens/gravacao-imagens';
import { ArmazenamentoImagensMemoria } from './armazenamento-imagens.memoria';
import { ProcessamentoImagensFalso } from './processamento-imagens.falso';

/** Base pública das imagens nos testes de unidade (a mesma de CONFIGURACAO_TESTE). */
export const URL_IMAGENS_TESTE = 'http://imagens.teste/projetolanche';

/** GravacaoImagens real sobre adaptadores em memória, com identificadores id1, id2, ... */
export function gravacaoImagensEmMemoria() {
  const processamento = new ProcessamentoImagensFalso();
  const armazenamento = new ArmazenamentoImagensMemoria();
  let contador = 0;
  const gravacao = new GravacaoImagens(
    processamento,
    armazenamento,
    URL_IMAGENS_TESTE,
    () => `id${++contador}`,
  );
  return { gravacao, processamento, armazenamento };
}
