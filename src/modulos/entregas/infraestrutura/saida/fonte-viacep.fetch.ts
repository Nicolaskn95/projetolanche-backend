import type { Cep } from '../../../../contratos';
import type { FonteViaCep } from './consulta-cep.viacep';
import type { RespostaHttp } from './resposta-viacep';

/** ViaCEP pelo `fetch` do Node; o tempo limite e a conversão ficam em ConsultaCepViaCep. */
export class FonteViaCepFetch implements FonteViaCep {
  constructor(private readonly urlBase: string) {}

  async buscar(cep: Cep): Promise<RespostaHttp> {
    const resposta = await fetch(`${this.urlBase}/${cep}/json/`);
    return { status: resposta.status, texto: await resposta.text() };
  }
}
