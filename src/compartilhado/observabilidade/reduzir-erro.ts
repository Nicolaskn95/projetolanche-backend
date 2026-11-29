import type { ErroRegistrado } from './campos-registro';

/** Erros do driver do MongoDB trazem o valor da chave na mensagem e em `keyValue` (RNF09). */
function ehErroDoMongo(erro: Error): boolean {
  return erro.name.startsWith('Mongo');
}

export function reduzirErro(erro: unknown): ErroRegistrado {
  if (!(erro instanceof Error)) {
    return {
      nome: 'ValorNaoErro',
      mensagem: 'Valor lançado que não é um Error.',
      pilha: '',
    };
  }
  if (ehErroDoMongo(erro)) {
    const { code } = erro as Error & { code?: unknown };
    return typeof code === 'number'
      ? { nome: erro.name, codigo: code }
      : { nome: erro.name };
  }
  const { name: nome, message: mensagem, stack: pilha = '' } = erro;
  return { nome, mensagem, pilha };
}
