import type { InicioConexaoWhatsapp } from '../../../../contratos';
import { naoAutenticado } from '../../../../compartilhado/autenticacao/erros-acesso';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { TokensAleatorios } from '../../../../compartilhado/tokens/tokens-aleatorios.porta';
import type { ConexaoWhatsappLoja } from '../../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import type {
  NovaSituacaoWhatsapp,
  WhatsappLoja,
} from '../../../lojas/dominio/whatsapp-loja';
import { decidirConexaoWhatsapp } from '../../dominio/decidir-conexao-whatsapp';
import { whatsappIndisponivel } from '../../dominio/erros-whatsapp';
import {
  conexaoWhatsappDe,
  hashTokenWebhook,
  nomeInstanciaWhatsapp,
  urlWebhookWhatsapp,
} from '../conexao-whatsapp';
import {
  Indisponivel,
  InstanciaInexistente,
  type ProvedorWhatsapp,
} from '../portas/provedor-whatsapp.porta';

/**
 * Inicia ou renova a conexão do WhatsApp da loja (RF30, RNF04, seção 11.22): grava o hash do
 * token antes de configurar o webhook, cria a instância se necessário, pede o QR Code e passa a
 * loja para `conectando` (ou aplica `consultarConexao` se a Evolution responder que já conectou).
 */
export class IniciarConexaoWhatsapp {
  constructor(
    private readonly conexaoLoja: ConexaoWhatsappLoja,
    private readonly provedor: ProvedorWhatsapp,
    private readonly tokens: TokensAleatorios,
    private readonly relogio: Relogio,
    /** `EVOLUTION_URL_RETORNO`, sem barra no fim. */
    private readonly urlRetorno: string,
  ) {}

  async executar(tenantId: TenantId): Promise<InicioConexaoWhatsapp> {
    const atual = await this.conexaoLoja.obter(tenantId);
    if (atual === null) throw naoAutenticado();
    if (atual.situacao === 'conectado') {
      return { conexao: conexaoWhatsappDe(atual), codigoQr: null };
    }
    const token = this.tokens.gerar();
    await this.conexaoLoja.gravarToken(tenantId, hashTokenWebhook(token));
    const urlWebhook = urlWebhookWhatsapp(this.urlRetorno, token);
    try {
      const instancia = await this.prepararInstancia(
        tenantId,
        atual.instancia,
        urlWebhook,
      );
      return await this.gerarOuConsultar(tenantId, atual, instancia);
    } catch (erro) {
      if (
        erro instanceof Indisponivel ||
        erro instanceof InstanciaInexistente
      ) {
        throw whatsappIndisponivel();
      }
      throw erro;
    }
  }

  private async prepararInstancia(
    tenantId: TenantId,
    instanciaAtual: string | null,
    urlWebhook: string,
  ): Promise<string> {
    const instancia = nomeInstanciaWhatsapp(tenantId);
    if (instanciaAtual === null) {
      return this.criarEConfigurar(tenantId, instancia, urlWebhook);
    }
    try {
      await this.provedor.configurarWebhook(instanciaAtual, urlWebhook);
      return instanciaAtual;
    } catch (erro) {
      if (!(erro instanceof InstanciaInexistente)) throw erro;
      await this.conexaoLoja.gravarInstancia(tenantId, null);
      return this.criarEConfigurar(tenantId, instancia, urlWebhook);
    }
  }

  private async criarEConfigurar(
    tenantId: TenantId,
    instancia: string,
    urlWebhook: string,
  ): Promise<string> {
    await this.provedor.criarInstancia(instancia);
    await this.conexaoLoja.gravarInstancia(tenantId, instancia);
    await this.provedor.configurarWebhook(instancia, urlWebhook);
    return instancia;
  }

  private async gerarOuConsultar(
    tenantId: TenantId,
    atual: WhatsappLoja,
    instancia: string,
  ): Promise<InicioConexaoWhatsapp> {
    const resultado = await this.provedor.gerarQrCode(instancia);
    if (resultado.tipo === 'ja_conectada') {
      const consultada = await this.provedor.consultarConexao(instancia);
      const agora = this.relogio.agora();
      const { nova, limparInstancia } = decidirConexaoWhatsapp(
        atual,
        consultada,
        agora,
      );
      if (limparInstancia) {
        await this.conexaoLoja.gravarInstancia(tenantId, null);
      }
      const resultante = await this.gravarOuReler(tenantId, atual, nova, agora);
      return { conexao: conexaoWhatsappDe(resultante), codigoQr: null };
    }
    const agora = this.relogio.agora();
    const nova: NovaSituacaoWhatsapp = {
      situacao: 'conectando',
      numero: atual.numero,
      conectadoEm: null,
      caiuEm: atual.caiuEm,
    };
    const resultante = await this.gravarOuReler(tenantId, atual, nova, agora);
    const codigoQr =
      resultante.situacao === 'conectado' ? null : resultado.codigoQr;
    return { conexao: conexaoWhatsappDe(resultante), codigoQr };
  }

  private async gravarOuReler(
    tenantId: TenantId,
    atual: WhatsappLoja,
    nova: NovaSituacaoWhatsapp | null,
    agora: Date,
  ): Promise<WhatsappLoja> {
    if (nova === null) return atual;
    const gravou = await this.conexaoLoja.gravarSituacao(
      tenantId,
      atual.atualizadoEm,
      nova,
      agora,
    );
    if (gravou) return { ...atual, ...nova, atualizadoEm: agora };
    const relida = await this.conexaoLoja.obter(tenantId);
    if (relida === null) throw naoAutenticado();
    return relida;
  }
}
