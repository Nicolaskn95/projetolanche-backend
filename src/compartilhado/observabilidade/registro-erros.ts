import type { ErroRegistrado } from './campos-registro';

/** Evento de erro para o serviço de erros centralizado: só os campos da linha de log (RNF09). */
export interface EventoErro {
  readonly mensagem: string;
  readonly erro: ErroRegistrado;
  /** Etiquetas do evento: `tenantId`, `numeroPedido`, `fila` e `job`, quando houver. */
  readonly etiquetas: Readonly<Record<string, string>>;
}

/** Porta de saída do serviço de erros (GlitchTip, seção 11.43). Nunca lança nem espera a rede. */
export interface RegistroErros {
  registrar(evento: EventoErro): void;
  /** Espera o que já foi enviado, até o limite; usado antes de encerrar o processo. */
  descarregar(limiteMs: number): Promise<void>;
}
