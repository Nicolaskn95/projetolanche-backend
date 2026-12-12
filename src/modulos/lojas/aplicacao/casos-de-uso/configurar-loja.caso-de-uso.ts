import type {
  AtualizarCorPrincipalEntrada,
  AtualizarDadosLojaEntrada,
  AtualizarFaixasAceiteEntrada,
  AtualizarEstiloCabecalhoEntrada,
  AtualizarHorariosLojaEntrada,
  AtualizarPadraoFundoEntrada,
  AtualizarPrazoAceiteEntrada,
  AtualizarRegrasPedidoEntrada,
  DefinirLojaPausadaEntrada,
  LojaPainel,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { garantirHorariosSemSobreposicao } from '../../dominio/horario-funcionamento';
import { enderecoMudou } from '../../dominio/endereco-loja';
import { pontoLojaObrigatorio } from '../../dominio/erros-loja';
import type { AlteracoesLoja } from '../../dominio/loja';
import type { UrlsImagens } from '../../../../compartilhado/imagens/gravacao-imagens';
import { daSessao, lojaPainelDe } from '../loja-painel';
import type { RepositorioLojas } from '../portas/repositorio-lojas.porta';

/**
 * Dados, horário de funcionamento (RF23), cor principal (RF12), pausa (RF24) e regras de pedido
 * (RF25) da loja da sessão, pelo painel. Cada atualização substitui só a parte nomeada e devolve a
 * loja inteira.
 */
export class ConfigurarLoja {
  constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly urls: UrlsImagens,
  ) {}

  async obter(tenantId: TenantId): Promise<LojaPainel> {
    return lojaPainelDe(
      daSessao(await this.repositorio.buscarPorId(tenantId)),
      this.urls,
    );
  }

  /**
   * Substitui nome, telefone e endereço (RF23), a cor principal (RF12), a pausa (RF24) ou o pedido
   * mínimo e os tempos estimados (RF25). O horário tem a própria operação, porque passa pela regra
   * de sobreposição.
   */
  atualizar(
    tenantId: TenantId,
    entrada:
      | AtualizarCorPrincipalEntrada
      | AtualizarPadraoFundoEntrada
      | AtualizarEstiloCabecalhoEntrada
      | DefinirLojaPausadaEntrada
      | AtualizarRegrasPedidoEntrada
      | AtualizarPrazoAceiteEntrada
      | AtualizarFaixasAceiteEntrada,
  ): Promise<LojaPainel> {
    return this.gravar(tenantId, entrada);
  }

  /**
   * Nome, telefone e endereço (RF23) com o Ponto da loja (RF11, p11, p12, S6-3): com ponto, grava
   * endereço e ponto juntos; sem ponto e endereço igual, mantém o ponto; sem ponto e endereço
   * mudado, no modo `raio` PONTO_LOJA_OBRIGATORIO sem gravar nada, no `bairro` apaga o ponto.
   */
  async atualizarDados(
    tenantId: TenantId,
    { pontoLoja, ...dados }: AtualizarDadosLojaEntrada,
  ): Promise<LojaPainel> {
    if (pontoLoja) return this.gravar(tenantId, { ...dados, pontoLoja });
    const loja = daSessao(await this.repositorio.buscarPorId(tenantId));
    if (!enderecoMudou(loja.endereco, dados.endereco)) {
      return this.gravar(tenantId, dados);
    }
    if (loja.modoEntrega === 'raio') throw pontoLojaObrigatorio();
    return this.gravar(tenantId, { ...dados, pontoLoja: null });
  }

  /** Faixas sobrepostas: HORARIOS_SOBREPOSTOS, sem gravar nada. */
  async atualizarHorarios(
    tenantId: TenantId,
    entrada: AtualizarHorariosLojaEntrada,
  ): Promise<LojaPainel> {
    garantirHorariosSemSobreposicao(entrada.horarios);
    return this.gravar(tenantId, entrada);
  }

  private async gravar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<LojaPainel> {
    return lojaPainelDe(
      daSessao(await this.repositorio.atualizar(tenantId, alteracoes)),
      this.urls,
    );
  }
}
