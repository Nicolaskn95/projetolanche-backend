import type { Coordenadas } from '../../src/contratos';
import type { EnderecoParaLocalizar } from '../../src/modulos/entregas/dominio/calculo-raio';
import type {
  GeocodificacaoEndereco,
  ResultadoEnderecoDe,
  ResultadoLocalizacao,
} from '../../src/modulos/entregas/aplicacao/portas/geocodificacao-endereco.porta';

/**
 * Geocodificação falsa: responde pela ordem das chamadas a `localizar` (a última se repete); nada chega à rede.
 * `consultas` guarda o que foi pedido, para o teste conferir a ordem das tentativas (S6-4).
 */
export class GeocodificacaoFalsa implements GeocodificacaoEndereco {
  readonly consultas: EnderecoParaLocalizar[] = [];
  readonly pontosConsultados: Coordenadas[] = [];
  respostasLocalizar: ResultadoLocalizacao[] = [{ situacao: 'indisponivel' }];
  respostaEnderecoDe: ResultadoEnderecoDe = { situacao: 'indisponivel' };

  localizar(endereco: EnderecoParaLocalizar): Promise<ResultadoLocalizacao> {
    const posicao = Math.min(
      this.consultas.length,
      this.respostasLocalizar.length - 1,
    );
    this.consultas.push(endereco);
    return Promise.resolve(
      this.respostasLocalizar[posicao] ?? { situacao: 'indisponivel' },
    );
  }

  enderecoDe(coordenadas: Coordenadas): Promise<ResultadoEnderecoDe> {
    this.pontosConsultados.push(coordenadas);
    return Promise.resolve(this.respostaEnderecoDe);
  }
}
