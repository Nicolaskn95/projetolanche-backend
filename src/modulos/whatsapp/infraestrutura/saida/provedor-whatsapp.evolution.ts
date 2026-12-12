import { Logger } from '@nestjs/common';

import type { ConfiguracaoEvolution } from '../../../../compartilhado/configuracao/configuracao';
import { lerJson } from '../../../../compartilhado/http/ler-json';
import { comTempoLimite } from '../../../../compartilhado/tempo/com-tempo-limite';
import {
  EnvioSemConfirmacao,
  Indisponivel,
  InstanciaDesconectada,
  InstanciaInexistente,
  NumeroInvalido,
  type ConexaoConsultada,
  type NotificacaoWhatsapp,
  type ProvedorWhatsapp,
  type ResultadoQrCode,
} from '../../aplicacao/portas/provedor-whatsapp.porta';
import {
  envioNaoSaiu,
  estadoDaEvolution,
  interpretarNotificacao,
  numeroDaInstancia,
  registroDe,
} from './conversoes-evolution';

/** Tempo máximo de cada chamada à Evolution API (seção 11.21, suposição da seção 12.1). */
export const TEMPO_LIMITE_EVOLUTION_MS = 10_000;

/** Eventos que a instância notifica (seção 11.21): sem base64, o QR Code vem no texto `code`. */
const EVENTOS_WEBHOOK = ['CONNECTION_UPDATE', 'QRCODE_UPDATED'];

const registro = new Logger('ProvedorWhatsappEvolution');

interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
  /** O corpo como veio, para o que não está em JSON. */
  readonly texto: string;
}

interface Chamada {
  readonly metodo: 'GET' | 'POST';
  readonly caminho: string;
  readonly corpo?: unknown;
}

/** O nome da instância é `loja-<tenantId>`, mas vai codificado no caminho mesmo assim. */
function caminhoDa(operacao: string, instancia: string): string {
  return `${operacao}/${encodeURIComponent(instancia)}`;
}

/**
 * Evolution API v2.2.3 como provedor de WhatsApp (seção 11.21; RF30, RNF04). Único lugar que
 * conhece URL, cabeçalho, caminho e formato de resposta dela. Usa o `fetch` do Node, sem SDK. Nenhum
 * log traz a chave, o QR Code, o texto enviado nem o número (RNF08, RNF13).
 */
export class ProvedorWhatsappEvolution implements ProvedorWhatsapp {
  constructor(
    private readonly configuracao: ConfiguracaoEvolution,
    private readonly tempoLimiteMs: number = TEMPO_LIMITE_EVOLUTION_MS,
  ) {}

  async criarInstancia(instancia: string): Promise<void> {
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: '/instance/create',
      corpo: {
        instanceName: instancia,
        integration: 'WHATSAPP-BAILEYS',
        qrcode: false,
      },
    });
    // 403: "This name is already in use" (a instância já existe) conta como sucesso.
    if (resposta.status === 403) return;
    this.exigirSucesso(resposta);
  }

  async configurarWebhook(instancia: string, url: string): Promise<void> {
    const resposta = await this.chamar({
      metodo: 'POST',
      caminho: caminhoDa('/webhook/set', instancia),
      corpo: {
        webhook: {
          enabled: true,
          url,
          byEvents: false,
          base64: false,
          events: EVENTOS_WEBHOOK,
        },
      },
    });
    this.exigirInstancia(resposta);
    this.exigirSucesso(resposta);
  }

  async gerarQrCode(instancia: string): Promise<ResultadoQrCode> {
    const resposta = await this.chamar({
      metodo: 'GET',
      caminho: caminhoDa('/instance/connect', instancia),
    });
    this.exigirInstancia(resposta);
    this.exigirSucesso(resposta);
    return qrCodeDe(registroDe(resposta.corpo));
  }

  async consultarConexao(instancia: string): Promise<ConexaoConsultada> {
    const resposta = await this.chamar({
      metodo: 'GET',
      caminho: caminhoDa('/instance/connectionState', instancia),
    });
    if (resposta.status !== 404) this.exigirSucesso(resposta);
    const estado = estadoDaEvolution(
      resposta.status,
      registroDe(registroDe(resposta.corpo)?.instance)?.state,
    );
    if (estado === null) throw new Indisponivel();
    if (estado !== 'aberta') return { estado, numero: null };
    return { estado, numero: await this.numeroConectado(instancia) };
  }

  async enviarTexto(
    instancia: string,
    numero: string,
    texto: string,
    digitandoMs: number,
  ): Promise<void> {
    const resposta = await this.chamar(
      {
        metodo: 'POST',
        caminho: caminhoDa('/message/sendText', instancia),
        corpo: { number: numero, text: texto, delay: digitandoMs },
      },
      // A Evolution só responde depois do "digitando".
      this.tempoLimiteMs + digitandoMs,
      (erro) =>
        envioNaoSaiu(erro) ? new Indisponivel() : new EnvioSemConfirmacao(),
    );
    if (resposta.status < 300) return;
    if (resposta.status === 400 && /"exists":\s*false/.test(resposta.texto))
      throw new NumeroInvalido();
    if (/connection closed|not connected/i.test(resposta.texto))
      throw new InstanciaDesconectada();
    // 504: o proxy desistiu de esperar a Evolution, que pode ter enviado.
    if (resposta.status === 504) throw new EnvioSemConfirmacao();
    throw new Indisponivel();
  }

  interpretarNotificacao(corpo: unknown): NotificacaoWhatsapp {
    return interpretarNotificacao(corpo);
  }

  /** O número vem da lista de instâncias (`ownerJid`), não do estado. */
  private async numeroConectado(instancia: string): Promise<string | null> {
    const resposta = await this.chamar({
      metodo: 'GET',
      caminho: `/instance/fetchInstances?instanceName=${encodeURIComponent(instancia)}`,
    });
    this.exigirSucesso(resposta);
    const lista: unknown[] = Array.isArray(resposta.corpo)
      ? resposta.corpo
      : [];
    const dados = registroDe(lista[0]);
    return numeroDaInstancia(dados);
  }

  private exigirInstancia({ status }: Resposta): void {
    if (status === 404) throw new InstanciaInexistente();
  }

  /** Qualquer resposta que não seja sucesso (inclusive 4xx de chave ou corpo recusado) é falha do provedor. */
  private exigirSucesso({ status }: Resposta): void {
    if (status >= 300) throw new Indisponivel();
  }

  /** Tempo esgotado e erro de rede viram `Indisponivel` (menos no envio de texto); cada operação decide o que fazer com o status. */
  private async chamar(
    chamada: Chamada,
    tempoLimiteMs: number = this.tempoLimiteMs,
    traduzir: (erro: unknown) => Error = () => new Indisponivel(),
  ): Promise<Resposta> {
    let resposta: Resposta;
    try {
      resposta = await comTempoLimite(this.requisitar(chamada), tempoLimiteMs);
    } catch (erro) {
      throw traduzir(erro);
    }
    if (resposta.status >= 400) {
      // Só o status e a operação: o corpo pode trazer número e texto (RNF13).
      registro.warn(
        `Evolution API respondeu ${resposta.status} em ${chamada.metodo} ${operacaoDe(chamada.caminho)}`,
      );
    }
    return resposta;
  }

  private async requisitar({
    metodo,
    caminho,
    corpo,
  }: Chamada): Promise<Resposta> {
    const resposta = await fetch(this.configuracao.url + caminho, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        apikey: this.configuracao.chaveApi,
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await resposta.text();
    return { status: resposta.status, corpo: lerJson(texto), texto };
  }
}

/** A Evolution responde 200 com `{ error: true }` quando a instância não está carregada. */
function exigirInstanciaCarregada(corpo: Record<string, unknown> | null): void {
  if (corpo?.error !== true) return;
  const inexistente =
    typeof corpo.message === 'string' && /does not exist/i.test(corpo.message);
  throw inexistente ? new InstanciaInexistente() : new Indisponivel();
}

/** Com o número já conectado, a Evolution devolve o estado da conexão no lugar do QR Code. */
function qrCodeDe(corpo: Record<string, unknown> | null): ResultadoQrCode {
  exigirInstanciaCarregada(corpo);
  if (registroDe(corpo?.instance)?.state === 'open')
    return { tipo: 'ja_conectada' };
  const codigo = corpo?.code;
  return {
    tipo: 'qr_code',
    codigoQr: typeof codigo === 'string' && codigo !== '' ? codigo : null,
  };
}

/** A operação sem o nome da instância e sem a consulta, para o log. */
function operacaoDe(caminho: string): string {
  return caminho.replace(/\?.*$/, '').replace(/^(\/[^/]+\/[^/]+)\/.*$/, '$1');
}
