import type { NumerosSemWhatsapp } from '../../src/modulos/whatsapp/aplicacao/portas/numeros-sem-whatsapp.porta';

/** Números sem WhatsApp em memória, sem validade. */
export class NumerosSemWhatsappMemoria implements NumerosSemWhatsapp {
  readonly numeros = new Set<string>();

  contem(numero: string): Promise<boolean> {
    return Promise.resolve(this.numeros.has(numero));
  }

  registrar(numero: string): Promise<void> {
    this.numeros.add(numero);
    return Promise.resolve();
  }
}
