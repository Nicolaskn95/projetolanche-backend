import {
  NodeClient,
  Scope,
  createTransport,
  defaultStackParser,
} from '@sentry/node';

import type { ErroRegistrado } from './campos-registro';
import type { EventoErro, RegistroErros } from './registro-erros';

type NodeClientOptions = ConstructorParameters<typeof NodeClient>[0];
type OpcoesTransporte = Parameters<typeof createTransport>[0];

/** Tempo máximo de cada envio ao GlitchTip: fora do ar ou lento não segura nada (seção 11.43). */
export const LIMITE_ENVIO_ERROS_MS = 2000;

export interface EntradaOpcoesSentry {
  readonly dsn: string;
  readonly ambiente: string;
  readonly release: string | undefined;
  readonly limiteEnvioMs?: number;
}

interface EventoComDadosDaRequisicao {
  request?: unknown;
  user?: unknown;
  breadcrumbs?: unknown;
}

/** Apaga do evento tudo que poderia levar dado pessoal da requisição (RNF09). */
export function limparEvento<T extends EventoComDadosDaRequisicao>(
  evento: T,
): Omit<T, 'request' | 'user' | 'breadcrumbs'> {
  const { request, user, breadcrumbs, ...resto } = evento;
  void request;
  void user;
  void breadcrumbs;
  return resto;
}

/** Envio por `fetch` com tempo limite; nunca é esperado por quem registra o erro. */
function transporteComLimite(limiteMs: number) {
  return (opcoes: OpcoesTransporte & { url: string }) =>
    createTransport(opcoes, async (pedido) => {
      const resposta = await fetch(opcoes.url, {
        method: 'POST',
        body: Buffer.from(pedido.body),
        signal: AbortSignal.timeout(limiteMs),
      });
      await resposta.arrayBuffer();
      return { statusCode: resposta.status };
    });
}

/** Opções do cliente do SDK: sem PII, sem integração automática, sem OpenTelemetry (seção 11.43). */
export function opcoesSentry({
  dsn,
  ambiente,
  release,
  limiteEnvioMs = LIMITE_ENVIO_ERROS_MS,
}: EntradaOpcoesSentry): NodeClientOptions {
  // `sendDefaultPii` não está nos tipos do SDK 11, mas a seção 11.43 o exige: vai explícito.
  const opcoes = {
    dsn,
    environment: ambiente,
    release,
    sendDefaultPii: false,
    integrations: [],
    // Sem gancho nos módulos do Node: o cliente só envia o que `registrar` mandar.
    enableRuntimeChannelInjection: false,
    stackParser: defaultStackParser,
    beforeSend: limparEvento,
    transport: transporteComLimite(limiteEnvioMs),
  };
  return opcoes;
}

function comoErro(erro: ErroRegistrado): Error {
  const resultado = new Error(
    'mensagem' in erro
      ? erro.mensagem
      : `Erro ${erro.nome} (sem mensagem, RNF09)`,
  );
  resultado.name = erro.nome;
  if ('pilha' in erro) resultado.stack = erro.pilha;
  return resultado;
}

/** Adaptador da porta `RegistroErros` sobre `@sentry/node`, usado só por `registrarErro`. */
export class RegistroErrosSentry implements RegistroErros {
  private readonly cliente: NodeClient;

  constructor(opcoes: NodeClientOptions) {
    this.cliente = new NodeClient(opcoes);
    this.cliente.init();
  }

  registrar(evento: EventoErro): void {
    try {
      const escopo = new Scope();
      escopo.setClient(this.cliente);
      escopo.setTags({ ...evento.etiquetas });
      escopo.setExtra('mensagem', evento.mensagem);
      this.cliente.captureException(comoErro(evento.erro), {}, escopo);
    } catch {
      // O serviço de erros nunca atrapalha a aplicação.
    }
  }

  async descarregar(limiteMs: number): Promise<void> {
    await this.cliente.flush(limiteMs);
  }
}

/** DSN vazia: sem serviço de erros e nenhuma chamada de rede. */
export function criarRegistroErros(
  entrada: Omit<EntradaOpcoesSentry, 'dsn'> & { dsn: string | null },
): RegistroErros | null {
  const { dsn } = entrada;
  return dsn === null
    ? null
    : new RegistroErrosSentry(opcoesSentry({ ...entrada, dsn }));
}
