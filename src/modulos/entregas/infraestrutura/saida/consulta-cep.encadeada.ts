import { Logger } from '@nestjs/common';

import type { Cep } from '../../../../contratos';
import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { ConsultaCep } from '../../aplicacao/portas/consulta-cep.porta';
import {
  CEP_INDISPONIVEL,
  type ResultadoCep,
} from '../../dominio/resultado-cep';
import {
  lerResultadoGuardado,
  serializarResultado,
} from './resultado-cep.cache';
import type { RespostaHttp } from './resposta-viacep';

/** Chamada HTTP a um serviço de CEP; a URL é própria de cada serviço. */
export interface FonteCep {
  buscar(cep: Cep): Promise<RespostaHttp>;
}

/** Cache de textos com validade (o Redis da aplicação). */
export interface CacheTexto {
  ler(chave: string): Promise<string | null>;
  gravar(chave: string, texto: string, validadeSegundos: number): Promise<void>;
}

/** Um serviço de CEP que lento não prende o checkout (RNF16; ARQUITETURA.md, 11.9, item 2). */
export const TEMPO_LIMITE_SERVICO_CEP_MS = 2000;

/** 30 dias (suposição da seção 12.1). */
export const VALIDADE_CACHE_CEP_SEGUNDOS = 2_592_000;

/** Um serviço da cadeia: a chamada HTTP e a conversão da resposta dele para o domínio. */
export interface ServicoCep {
  readonly fonte: FonteCep;
  readonly converter: (cep: Cep, resposta: RespostaHttp) => ResultadoCep;
}

const registro = new Logger('ConsultaCep');

/**
 * Consulta de CEP em cadeia, com cache (seção 11.9; RNF16). Os serviços são tentados na ordem
 * (ViaCEP, BrasilAPI, OpenCEP); o seguinte só é chamado quando o anterior está indisponível (rede,
 * 2 s esgotados, 5xx, 429 ou formato inválido). "Não encontrado" de quem respondeu é final. O
 * cache guarda o resultado já convertido (encontrado ou não) e nunca a indisponibilidade. Com o
 * Redis fora do ar segue sem cache (falha aberta, com log de erro).
 */
export class ConsultaCepEncadeada implements ConsultaCep {
  constructor(
    private readonly servicos: readonly ServicoCep[],
    private readonly cache: CacheTexto,
  ) {}

  async consultar(cep: Cep): Promise<ResultadoCep> {
    const chave = `cep:${cep}`;
    const guardado = await this.doCache(chave);
    return guardado === null ? this.dosServicos(cep, chave) : guardado;
  }

  private async doCache(chave: string): Promise<ResultadoCep | null> {
    const texto = await this.semFalhar(this.cache.ler(chave), null);
    return texto === null ? null : lerResultadoGuardado(texto);
  }

  private async dosServicos(cep: Cep, chave: string): Promise<ResultadoCep> {
    for (const servico of this.servicos) {
      const resultado = await this.consultarServico(servico, cep);
      if (resultado.situacao === 'indisponivel') continue;
      await this.semFalhar(
        this.cache.gravar(
          chave,
          serializarResultado(resultado),
          VALIDADE_CACHE_CEP_SEGUNDOS,
        ),
        undefined,
      );
      return resultado;
    }
    return CEP_INDISPONIVEL;
  }

  private async consultarServico(
    { fonte, converter }: ServicoCep,
    cep: Cep,
  ): Promise<ResultadoCep> {
    const resposta = await comTempoLimite(
      fonte.buscar(cep),
      TEMPO_LIMITE_SERVICO_CEP_MS,
    ).catch(() => null);
    return resposta === null ? CEP_INDISPONIVEL : converter(cep, resposta);
  }

  private semFalhar<T>(operacao: Promise<T>, padrao: T): Promise<T> {
    return comTempoLimite(operacao, TEMPO_LIMITE_CURTO_MS).catch(() => {
      registro.error('Cache de CEP indisponível; a consulta segue sem ele.');
      return padrao;
    });
  }
}
