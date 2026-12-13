import type { HydratedDocument } from 'mongoose';

import type { ProvedorPix } from '../../../../contratos';
import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type { CredenciaisCifradasNovas } from '../../aplicacao/portas/conexao-pix-loja.porta';
import type { RepositorioLojas } from '../../aplicacao/portas/repositorio-lojas.porta';
import type { ConexaoPix } from '../../dominio/conexao-pix';
import { slugIndisponivel } from '../../dominio/erros-loja';
import type { AlteracoesLoja, Loja, LojaNova } from '../../dominio/loja';
import type { DocumentoLoja } from './lojas.esquema';

function paraLoja(documento: HydratedDocument<DocumentoLoja>): Loja {
  const {
    _id,
    nome,
    slug,
    logoChave,
    corPrincipal,
    padraoFundo,
    estiloCabecalho,
    capaChave,
    situacao,
    horarios,
    telefone,
    endereco,
    pausada,
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
    prazoAceiteMinutos,
    faixasAceite,
    modoEntrega,
    pontoLoja,
    faixasDistancia,
    provedorPix,
    whatsapp,
    criadoEm,
  } = documento.toObject({ flattenObjectIds: true });
  return {
    id: tenantIdDe(_id),
    nome,
    slug,
    logoChave,
    corPrincipal,
    padraoFundo,
    estiloCabecalho,
    capaChave,
    situacao,
    horarios,
    telefone,
    endereco,
    pausada,
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
    prazoAceiteMinutos,
    faixasAceite,
    modoEntrega,
    pontoLoja,
    faixasDistancia,
    provedorPix,
    whatsappConectado: whatsapp.situacao === 'conectado',
    criadoEm,
  };
}

export class RepositorioLojasMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements RepositorioLojas
{
  async inserir(loja: LojaNova): Promise<Loja> {
    try {
      const [criada] = await this.modelo.create([
        { ...loja, faixasDistancia: [...loja.faixasDistancia] },
      ]);
      return paraLoja(criada);
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, { slug: slugIndisponivel });
    }
  }

  async buscarPorId(tenantId: TenantId): Promise<Loja | null> {
    return converterSeExiste(await this.modelo.findById(tenantId), paraLoja);
  }

  async buscarPorSlug(slug: string): Promise<Loja | null> {
    return converterSeExiste(await this.modelo.findOne({ slug }), paraLoja);
  }

  async atualizar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<Loja | null> {
    return converterSeExiste(
      await this.modelo.findByIdAndUpdate(
        tenantId,
        { $set: alteracoes },
        { returnDocument: 'after' },
      ),
      paraLoja,
    );
  }

  substituirLogo(
    tenantId: TenantId,
    logoChave: string | null,
  ): Promise<Loja | null> {
    return this.substituirChave(tenantId, { logoChave });
  }

  substituirCapa(
    tenantId: TenantId,
    capaChave: string | null,
  ): Promise<Loja | null> {
    return this.substituirChave(tenantId, { capaChave });
  }

  private async substituirChave(
    tenantId: TenantId,
    chave: { logoChave: string | null } | { capaChave: string | null },
  ): Promise<Loja | null> {
    return converterSeExiste(
      await this.modelo.findByIdAndUpdate(
        tenantId,
        { $set: chave },
        { returnDocument: 'before' },
      ),
      paraLoja,
    );
  }

  async obter(tenantId: TenantId): Promise<ConexaoPix | null> {
    return converterSeExiste(
      await this.modelo.findById(tenantId),
      (documento: HydratedDocument<DocumentoLoja>) =>
        paraLoja(documento).provedorPix,
    );
  }

  async salvar(tenantId: TenantId, conexao: ConexaoPix): Promise<void> {
    await this.modelo.updateOne(
      { _id: tenantId },
      { $set: { provedorPix: conexao } },
    );
  }

  async marcarCredenciaisRecusadas(
    tenantId: TenantId,
    instante: Date,
  ): Promise<void> {
    await this.modelo.updateOne(
      { _id: tenantId, provedorPix: { $ne: null } },
      { $set: { 'provedorPix.credenciaisRecusadasEm': instante } },
    );
  }

  async trocarCredenciais(
    tenantId: TenantId,
    tokenRenovacaoAnteriorCifrado: string,
    novas: CredenciaisCifradasNovas,
  ): Promise<boolean> {
    const resultado = await this.modelo.updateOne(
      {
        _id: tenantId,
        'provedorPix.tokenRenovacaoCifrado': tokenRenovacaoAnteriorCifrado,
      },
      {
        $set: {
          'provedorPix.tokenAcessoCifrado': novas.tokenAcessoCifrado,
          'provedorPix.tokenRenovacaoCifrado': novas.tokenRenovacaoCifrado,
          'provedorPix.expiraEm': novas.expiraEm,
        },
      },
    );
    return atualizouUmDocumento(resultado);
  }

  async reservarParaPedido(
    tenantId: TenantId,
    provedor: ProvedorPix,
    idConta: string,
  ): Promise<boolean> {
    const resultado = await this.modelo.updateOne(
      {
        _id: tenantId,
        'provedorPix.provedor': provedor,
        'provedorPix.idConta': idConta,
      },
      { $inc: { 'provedorPix.pedidosGravados': 1 } },
    );
    return atualizouUmDocumento(resultado);
  }

  async remover(tenantId: TenantId): Promise<void> {
    await this.modelo.updateOne(
      { _id: tenantId },
      { $set: { provedorPix: null } },
    );
  }
}
