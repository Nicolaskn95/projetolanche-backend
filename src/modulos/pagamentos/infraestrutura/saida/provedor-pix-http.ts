import { Logger } from '@nestjs/common';
import type { z } from 'zod';

import { comTempoLimite } from '../../../../compartilhado/tempo/com-tempo-limite';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
  type CredenciaisRenovadas,
} from '../../aplicacao/portas/provedor-pix.porta';

/** Tempo máximo de cada chamada ao provedor (seção 11.14, suposição da seção 12.1). */
export const TEMPO_LIMITE_PROVEDOR_MS = 10_000;

/** A resposta HTTP do provedor: o status e o corpo já lido como JSON (ou texto). */
export interface Resposta {
  readonly status: number;
  readonly corpo: unknown;
}

/** O que toda chamada ao provedor tem; cada adaptador acrescenta o que a API dele pede. */
export interface ChamadaHttp {
  readonly metodo: 'GET' | 'POST';
  readonly caminho: string;
}

/** Os tokens do OAuth que os dois provedores devolvem, com a validade em segundos. */
interface TokensOAuth {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly expires_in: number;
}

/**
 * O que os adaptadores HTTP dos provedores PIX têm em comum: tempo limite, leitura do corpo no
 * formato esperado, token recusado e validade das credenciais. A URL, os cabeçalhos e os campos
 * continuam em cada adaptador (seção 12.5).
 */
export abstract class ProvedorPixHttp<
  Configuracao extends { readonly urlApi: string },
  Chamada extends ChamadaHttp,
> {
  private readonly registro = new Logger(this.constructor.name);

  constructor(
    protected readonly configuracao: Configuracao,
    protected readonly relogio: Relogio,
    protected readonly tempoLimiteMs: number = TEMPO_LIMITE_PROVEDOR_MS,
  ) {}

  protected abstract requisitar(chamada: Chamada): Promise<Resposta>;

  /** O texto do log de uma resposta 4xx ou 5xx: nunca o identificador nem dado do pedido (RNF13). */
  protected abstract avisoDeErro(resposta: Resposta, chamada: Chamada): string;

  /** Só o 401 é token da loja recusado; o 403 não revoga a conexão. */
  protected recusarCredenciais({ status }: Resposta): void {
    if (status === 401) throw new CredenciaisRecusadas();
  }

  /** Corpo de sucesso no formato esperado; qualquer outra resposta é falha do provedor. */
  protected ler<T extends z.ZodType>(
    esquema: T,
    { status, corpo }: Resposta,
  ): z.infer<T> {
    const dados = esquema.safeParse(corpo);
    if (status >= 300 || !dados.success) throw new ProvedorIndisponivel();
    return dados.data;
  }

  protected credenciaisDe(tokens: TokensOAuth): CredenciaisRenovadas {
    return {
      tokenAcesso: tokens.access_token,
      tokenRenovacao: tokens.refresh_token,
      expiraEm: new Date(
        this.relogio.agora().getTime() + tokens.expires_in * 1000,
      ),
    };
  }

  /** A renovação: 4xx é refresh token recusado; o resto, o corpo no formato esperado. */
  protected renovada(
    resposta: Resposta,
    esquema: z.ZodType<TokensOAuth>,
  ): CredenciaisRenovadas {
    if (resposta.status >= 400) throw new CredenciaisRecusadas();
    return this.credenciaisDe(this.ler(esquema, resposta));
  }

  /** Tempo esgotado, erro de rede e 5xx viram ProvedorIndisponivel. */
  protected async chamar(chamada: Chamada): Promise<Resposta> {
    let resposta: Resposta;
    try {
      resposta = await comTempoLimite(
        this.requisitar(chamada),
        this.tempoLimiteMs,
      );
    } catch {
      throw new ProvedorIndisponivel();
    }
    if (resposta.status >= 400) {
      this.registro.warn(this.avisoDeErro(resposta, chamada));
    }
    if (resposta.status >= 500) throw new ProvedorIndisponivel();
    return resposta;
  }
}
