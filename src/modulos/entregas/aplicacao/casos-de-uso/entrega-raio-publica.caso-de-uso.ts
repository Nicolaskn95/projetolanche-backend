import {
  cepSchema,
  ufSchema,
  type Cep,
  type ConsultaCepRaio,
  type Coordenadas,
  type EnderecoPorLocalizacao,
  type LocalizacaoEntrega,
} from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import { paraConsultaCepPainel } from '../../../lojas/aplicacao/casos-de-uso/consultar-cep-painel.caso-de-uso';
import type { ConfiguracaoEntregaLoja } from '../../../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import type { EnderecoCompleto } from '../../dominio/calculo-raio';
import { lojaNoRaio } from '../loja-no-raio';
import { buscarRegiao } from '../localizar-regiao';
import type { ConsultaCep } from '../portas/consulta-cep.porta';
import type {
  EnderecoParcial,
  GeocodificacaoEndereco,
} from '../portas/geocodificacao-endereco.porta';

const SO_DIGITOS = /^\d{1,10}$/;

/** Campo que o serviço não trouxe, ou trouxe vazio, vira `null`: o cliente completa na tela. */
function textoOuNulo(valor: string | null): string | null {
  return valor !== null && valor.trim() !== '' ? valor.trim() : null;
}

/** O que o serviço devolveu, no formato do contrato: CEP, UF e número inválidos viram `null`. */
function enderecoParaTela(endereco: EnderecoParcial) {
  const cep = cepSchema.safeParse(endereco.cep);
  const uf = ufSchema.safeParse(endereco.uf);
  const numero = textoOuNulo(endereco.numero);
  return {
    cep: cep.success ? cep.data : null,
    logradouro: textoOuNulo(endereco.logradouro),
    numero: numero !== null && SO_DIGITOS.test(numero) ? numero : null,
    bairro: textoOuNulo(endereco.bairro),
    cidade: textoOuNulo(endereco.cidade),
    uf: uf.success ? uf.data : null,
  };
}

/**
 * Mapa da entrega por raio vista pelo cliente final, com a loja do slug (RF16; p2, p5, p6): CEP, localização do
 * endereço digitado e endereço do aparelho. Todas conferem o modo raio (S6-14) e nenhuma grava nada (S6-6).
 */
export class EntregaRaioPublica {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly configuracao: ConfiguracaoEntregaLoja,
    private readonly ceps: ConsultaCep,
    private readonly geocodificacao: GeocodificacaoEndereco,
  ) {}

  /** Só o endereço do CEP, sem dizer se há entrega (p2). */
  async consultarCep(slug: string, cep: Cep): Promise<ConsultaCepRaio> {
    await lojaNoRaio(this.resolucao, this.configuracao, slug);
    return paraConsultaCepPainel(await this.ceps.consultar(cep));
  }

  /** Nunca falha (p6): sem nada achado ou com o serviço fora do ar, o último recurso é o Ponto da loja. */
  async localizar(
    slug: string,
    endereco: EnderecoCompleto,
  ): Promise<LocalizacaoEntrega> {
    const { pontoLoja } = await lojaNoRaio(
      this.resolucao,
      this.configuracao,
      slug,
    );
    const regiao = await buscarRegiao(this.geocodificacao, endereco);
    if (regiao === null)
      return { situacao: 'aproximado', coordenadas: pontoLoja };
    return {
      situacao: regiao.exato ? 'encontrado' : 'aproximado',
      coordenadas: regiao.coordenadas,
    };
  }

  /** Endereço das coordenadas do aparelho (p5), só para preencher a tela. */
  async enderecoPorLocalizacao(
    slug: string,
    coordenadas: Coordenadas,
  ): Promise<EnderecoPorLocalizacao> {
    await lojaNoRaio(this.resolucao, this.configuracao, slug);
    const resultado = await this.geocodificacao.enderecoDe(coordenadas);
    if (resultado.situacao !== 'achado') return { situacao: 'nao_encontrado' };
    return {
      situacao: 'encontrado',
      endereco: enderecoParaTela(resultado.endereco),
    };
  }
}
