import type { CacheTexto } from '../../src/modulos/entregas/infraestrutura/saida/consulta-cep.encadeada';

/** Cache em memória que guarda a validade pedida; `fora` simula o Redis fora do ar. */
export class CacheTextoMemoria implements CacheTexto {
  readonly itens = new Map<string, { texto: string; validade: number }>();
  fora = false;

  ler(chave: string): Promise<string | null> {
    if (this.fora) return Promise.reject(new Error('Redis fora do ar'));
    return Promise.resolve(this.itens.get(chave)?.texto ?? null);
  }

  gravar(chave: string, texto: string, validade: number): Promise<void> {
    if (this.fora) return Promise.reject(new Error('Redis fora do ar'));
    this.itens.set(chave, { texto, validade });
    return Promise.resolve();
  }
}
