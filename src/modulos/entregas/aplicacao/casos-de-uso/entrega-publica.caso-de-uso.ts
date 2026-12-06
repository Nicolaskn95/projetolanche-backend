import type {
  BairrosAtendidos,
  Cep,
  ConsultaCep as SituacaoCep,
} from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import {
  ESCOLHER_BAIRRO,
  situacaoDoEndereco,
} from '../../dominio/consulta-cep';
import { normalizarLugar } from '../../dominio/nome-lugar';
import type { ConsultaCep } from '../portas/consulta-cep.porta';
import type { RepositorioZonasEntrega } from '../portas/repositorio-zonas-entrega.porta';

/**
 * Entrega vista pelo cliente final, com a loja do slug (seção 5.3): os bairros atendidos (RF11) e
 * a consulta de CEP (RF16). O cache guarda só a resposta do ViaCEP; a zona é lida a cada consulta,
 * para a taxa ser sempre a cadastrada (ARQUITETURA.md, seção 11.9, item 6).
 */
export class EntregaPublica {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly zonas: RepositorioZonasEntrega,
    private readonly ceps: ConsultaCep,
  ) {}

  async listarBairros(slug: string): Promise<BairrosAtendidos> {
    const tenantId = await this.resolucao.porSlug(slug);
    return { bairros: await this.zonas.listar(tenantId) };
  }

  async consultarCep(slug: string, cep: Cep): Promise<SituacaoCep> {
    const tenantId = await this.resolucao.porSlug(slug);
    const resultado = await this.ceps.consultar(cep);
    if (resultado.situacao !== 'com_bairro') return ESCOLHER_BAIRRO;
    const { endereco } = resultado;
    const zona = await this.zonas.buscarPorLugar(
      tenantId,
      normalizarLugar(endereco.cidade, endereco.bairro),
    );
    return situacaoDoEndereco(endereco, zona);
  }
}
