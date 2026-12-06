import type { Cep } from '../../../../contratos';
import type { FonteCep } from './consulta-cep.encadeada';
import type { RespostaHttp } from './resposta-viacep';

/** Serviço de CEP pelo `fetch` do Node; o tempo limite e a conversão ficam em ServicoCepHttp. */
export class FonteCepFetch implements FonteCep {
  constructor(private readonly montarUrl: (cep: Cep) => string) {}

  async buscar(cep: Cep): Promise<RespostaHttp> {
    const resposta = await fetch(this.montarUrl(cep));
    return { status: resposta.status, texto: await resposta.text() };
  }
}
