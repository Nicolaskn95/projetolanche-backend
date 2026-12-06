import type { Cep, EnderecoCep } from '../../src/contratos';
import type { ConsultaCep } from '../../src/modulos/entregas/aplicacao/portas/consulta-cep.porta';
import type { ResultadoCep } from '../../src/modulos/entregas/dominio/resultado-cep';

/** CEPs conhecidos em memória; CEP fora do mapa responde `nao_encontrado`. */
export class ConsultaCepMemoria implements ConsultaCep {
  readonly consultados: Cep[] = [];
  private readonly resultados = new Map<Cep, ResultadoCep>();
  private readonly enderecos = new Map<Cep, EnderecoCep>();

  cadastrar(endereco: EnderecoCep): void {
    this.enderecos.set(endereco.cep, endereco);
  }

  /** Fixa o resultado de um CEP, inclusive os que o endereço completo não cobre. */
  responder(cep: Cep, resultado: ResultadoCep): void {
    this.resultados.set(cep, resultado);
  }

  consultar(cep: Cep): Promise<ResultadoCep> {
    this.consultados.push(cep);
    const endereco = this.enderecos.get(cep);
    const fixado = this.resultados.get(cep);
    if (fixado !== undefined) return Promise.resolve(fixado);
    return Promise.resolve(
      endereco === undefined
        ? { situacao: 'nao_encontrado' }
        : { situacao: 'com_bairro', endereco },
    );
  }
}
