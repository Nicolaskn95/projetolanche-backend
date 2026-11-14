/**
 * Porta de saída: confere se uma dependência externa responde.
 * A promessa resolve quando a dependência está operante e rejeita quando não está.
 * O tempo limite é aplicado pelo caso de uso, não pelo adaptador.
 */
export interface VerificadorComponente {
  verificar(): Promise<void>;
}

export const VERIFICADOR_MONGODB = Symbol('VERIFICADOR_MONGODB');
export const VERIFICADOR_REDIS = Symbol('VERIFICADOR_REDIS');
