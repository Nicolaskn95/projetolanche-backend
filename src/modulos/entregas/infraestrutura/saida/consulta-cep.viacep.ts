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
import { converterRespostaViaCep, type RespostaHttp } from './resposta-viacep';

/** Chamada HTTP ao ViaCEP (`VIACEP_URL + "/" + cep + "/json/"`). */
export interface FonteViaCep {
  buscar(cep: Cep): Promise<RespostaHttp>;
}

/** Cache de textos com validade (o Redis da aplicação). */
export interface CacheTexto {
  ler(chave: string): Promise<string | null>;
  gravar(chave: string, texto: string, validadeSegundos: number): Promise<void>;
}

/** O ViaCEP lento não prende o checkout (RNF16; ARQUITETURA.md, 11.9, item 2). */
export const TEMPO_LIMITE_VIACEP_MS = 2000;

/** 30 dias (suposição da seção 12.1). */
export const VALIDADE_CACHE_CEP_SEGUNDOS = 2_592_000;

const registro = new Logger('ConsultaCep');

/**
 * Consulta de CEP com cache (seção 11.9, itens 2 a 4). Guarda o texto da resposta aproveitável do
 * ViaCEP (CEP encontrado ou não) e nunca a falha. Com o Redis fora do ar segue sem cache (falha
 * aberta, com log de erro), porque a indisponibilidade não pode impedir o pedido (RNF16).
 */
export class ConsultaCepViaCep implements ConsultaCep {
  constructor(
    private readonly fonte: FonteViaCep,
    private readonly cache: CacheTexto,
  ) {}

  async consultar(cep: Cep): Promise<ResultadoCep> {
    const chave = `viacep:${cep}`;
    const guardado = await this.doCache(cep, chave);
    return guardado === null ? this.doViaCep(cep, chave) : guardado;
  }

  private async doCache(cep: Cep, chave: string): Promise<ResultadoCep | null> {
    const texto = await this.semFalhar(this.cache.ler(chave), null);
    if (texto === null) return null;
    const resultado = converterRespostaViaCep(cep, { status: 200, texto });
    return resultado.situacao === 'indisponivel' ? null : resultado;
  }

  private async doViaCep(cep: Cep, chave: string): Promise<ResultadoCep> {
    const resposta = await comTempoLimite(
      this.fonte.buscar(cep),
      TEMPO_LIMITE_VIACEP_MS,
    ).catch(() => null);
    if (resposta === null) return CEP_INDISPONIVEL;
    const resultado = converterRespostaViaCep(cep, resposta);
    if (resultado.situacao !== 'indisponivel') {
      await this.semFalhar(
        this.cache.gravar(chave, resposta.texto, VALIDADE_CACHE_CEP_SEGUNDOS),
        undefined,
      );
    }
    return resultado;
  }

  private semFalhar<T>(operacao: Promise<T>, padrao: T): Promise<T> {
    return comTempoLimite(operacao, TEMPO_LIMITE_CURTO_MS).catch(() => {
      registro.error('Cache do ViaCEP indisponível; a consulta segue sem ele.');
      return padrao;
    });
  }
}
