/**
 * Lembra por um tempo os números que o provedor disse não terem WhatsApp, para não insistir neles
 * a cada mudança de status (RNF04). É só uma dica: nenhuma operação lança.
 */
export interface NumerosSemWhatsapp {
  /** Na dúvida (cache fora do ar), `false`: o provedor decide. */
  contem(numero: string): Promise<boolean>;
  registrar(numero: string): Promise<void>;
}

export const NUMEROS_SEM_WHATSAPP = Symbol('NUMEROS_SEM_WHATSAPP');
