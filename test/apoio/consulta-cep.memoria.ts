import type { Cep, EnderecoCep } from '../../src/contratos';
import type { ConsultaCep } from '../../src/modulos/entregas/aplicacao/portas/consulta-cep.porta';

/** CEPs conhecidos em memória; CEP fora do mapa responde como o ViaCEP sem bairro (null). */
export class ConsultaCepMemoria implements ConsultaCep {
  readonly consultados: Cep[] = [];
  private readonly enderecos = new Map<Cep, EnderecoCep>();

  cadastrar(endereco: EnderecoCep): void {
    this.enderecos.set(endereco.cep, endereco);
  }

  consultar(cep: Cep): Promise<EnderecoCep | null> {
    this.consultados.push(cep);
    return Promise.resolve(this.enderecos.get(cep) ?? null);
  }
}
