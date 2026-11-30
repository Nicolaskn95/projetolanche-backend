/**
 * Liga a resposta da criacao do pedido ao `pedido:recebido` do painel da mesma loja, pela chave `<loja>#<numero>`.
 * O evento pode chegar antes da resposta; nesse caso o tempo e 0.
 */
export class CorrelacaoPedidos {
  private readonly respostas = new Map<string, number>();
  private readonly eventos = new Map<string, number>();

  respostaRecebida(chave: string, instante: number): void {
    this.respostas.set(chave, instante);
  }

  eventoRecebido(chave: string, instante: number): void {
    if (!this.eventos.has(chave)) this.eventos.set(chave, instante);
  }

  tempos(): number[] {
    const resultado: number[] = [];
    for (const [chave, resposta] of this.respostas) {
      const evento = this.eventos.get(chave);
      if (evento !== undefined) resultado.push(Math.max(0, evento - resposta));
    }
    return resultado;
  }

  semEvento(): string[] {
    return [...this.respostas.keys()].filter(
      (chave) => !this.eventos.has(chave),
    );
  }
}
