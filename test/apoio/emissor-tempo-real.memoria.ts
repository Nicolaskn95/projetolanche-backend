import type { EmissorTempoReal } from '../../src/compartilhado/tempo-real/emissor-tempo-real.porta';

export interface Emissao {
  readonly namespace: string;
  readonly sala: string;
  readonly nomeEvento: string;
  readonly carga: unknown;
}

/** Guarda o que foi emitido; com `falhar` (ou no namespace `falharEm`) lança, como um emissor quebrado. */
export class EmissorTempoRealMemoria implements EmissorTempoReal {
  readonly emitidos: Emissao[] = [];
  readonly desconectadas: { namespace: string; sala: string }[] = [];
  falhar = false;
  falharEm: string | null = null;

  emitir(
    namespace: string,
    sala: string,
    nomeEvento: string,
    carga: unknown,
  ): void {
    if (this.falhar || this.falharEm === namespace) {
      throw new Error('emissor fora do ar');
    }
    this.emitidos.push({ namespace, sala, nomeEvento, carga });
  }

  desconectar(namespace: string, sala: string): void {
    if (this.falhar || this.falharEm === namespace) {
      throw new Error('emissor fora do ar');
    }
    this.desconectadas.push({ namespace, sala });
  }
}
