import { Controller, UploadedFile } from '@nestjs/common';

import {
  rotaAtualizarCorPrincipal,
  rotaConsultarCepPainel,
  rotaAtualizarEstiloCabecalho,
  rotaAtualizarPadraoFundo,
  rotaAtualizarFaixasAceite,
  rotaAtualizarPrazoAceite,
  rotaAtualizarDadosLoja,
  rotaAtualizarHorariosLoja,
  rotaAtualizarRegrasPedido,
  rotaDefinirLojaPausada,
  rotaEnviarCapa,
  rotaEnviarLogo,
  rotaObterLoja,
  rotaRemoverCapa,
  rotaRemoverLogo,
  type AtualizarCorPrincipalEntrada,
  type ConsultaCepPainel,
  type ParametrosConsultaCepPainel,
  type AtualizarEstiloCabecalhoEntrada,
  type AtualizarPadraoFundoEntrada,
  type AtualizarFaixasAceiteEntrada,
  type AtualizarPrazoAceiteEntrada,
  type AtualizarDadosLojaEntrada,
  type AtualizarHorariosLojaEntrada,
  type AtualizarRegrasPedidoEntrada,
  type DefinirLojaPausadaEntrada,
  type LojaPainel,
} from '../../../../contratos';
import type { ArquivoEnviado } from '../../../../compartilhado/imagens/gravacao-imagens';
import { ReceberImagem } from '../../../../compartilhado/imagens/receber-imagem.decorator';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ConsultarCepPainel } from '../../aplicacao/casos-de-uso/consultar-cep-painel.caso-de-uso';
import { ConfigurarLoja } from '../../aplicacao/casos-de-uso/configurar-loja.caso-de-uso';
import {
  TrocarCapa,
  TrocarLogo,
} from '../../aplicacao/casos-de-uso/trocar-imagem-loja.caso-de-uso';

/**
 * Rotas de `/api/painel/loja` (RF23, RF12, RF24, RF25). A loja é sempre a do token de acesso: nenhuma rota
 * recebe identificador de loja (ARQUITETURA.md, seção 5.3).
 */
@Controller()
export class LojaControlador {
  constructor(
    private readonly configurarLoja: ConfigurarLoja,
    private readonly trocarLogo: TrocarLogo,
    private readonly trocarCapa: TrocarCapa,
    private readonly consultarCepPainel: ConsultarCepPainel,
  ) {}

  @Rota(rotaObterLoja)
  obter(@TenantAtual() tenantId: TenantId): Promise<LojaPainel> {
    return this.configurarLoja.obter(tenantId);
  }

  @Rota(rotaConsultarCepPainel)
  consultarCep(
    @Entrada(rotaConsultarCepPainel, 'parametros')
    { cep }: ParametrosConsultaCepPainel,
  ): Promise<ConsultaCepPainel> {
    return this.consultarCepPainel.consultar(cep);
  }

  @Rota(rotaAtualizarDadosLoja)
  atualizarDados(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarDadosLoja, 'corpo')
    entrada: AtualizarDadosLojaEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizarDados(tenantId, entrada);
  }

  @Rota(rotaAtualizarHorariosLoja)
  atualizarHorarios(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarHorariosLoja, 'corpo')
    entrada: AtualizarHorariosLojaEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizarHorarios(tenantId, entrada);
  }

  @Rota(rotaAtualizarCorPrincipal)
  atualizarCorPrincipal(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarCorPrincipal, 'corpo')
    entrada: AtualizarCorPrincipalEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaAtualizarPadraoFundo)
  atualizarPadraoFundo(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarPadraoFundo, 'corpo')
    entrada: AtualizarPadraoFundoEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaAtualizarEstiloCabecalho)
  atualizarEstiloCabecalho(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarEstiloCabecalho, 'corpo')
    entrada: AtualizarEstiloCabecalhoEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaDefinirLojaPausada)
  definirPausada(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaDefinirLojaPausada, 'corpo')
    entrada: DefinirLojaPausadaEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaAtualizarRegrasPedido)
  atualizarRegrasPedido(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarRegrasPedido, 'corpo')
    entrada: AtualizarRegrasPedidoEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaAtualizarPrazoAceite)
  atualizarPrazoAceite(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarPrazoAceite, 'corpo')
    entrada: AtualizarPrazoAceiteEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaAtualizarFaixasAceite)
  atualizarFaixasAceite(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarFaixasAceite, 'corpo')
    entrada: AtualizarFaixasAceiteEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaEnviarLogo)
  @ReceberImagem(rotaEnviarLogo)
  enviarLogo(
    @TenantAtual() tenantId: TenantId,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
  ): Promise<LojaPainel> {
    return this.trocarLogo.enviar(tenantId, arquivo);
  }

  @Rota(rotaRemoverLogo)
  removerLogo(@TenantAtual() tenantId: TenantId): Promise<void> {
    return this.trocarLogo.remover(tenantId);
  }

  @Rota(rotaEnviarCapa)
  @ReceberImagem(rotaEnviarCapa)
  enviarCapa(
    @TenantAtual() tenantId: TenantId,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
  ): Promise<LojaPainel> {
    return this.trocarCapa.enviar(tenantId, arquivo);
  }

  @Rota(rotaRemoverCapa)
  removerCapa(@TenantAtual() tenantId: TenantId): Promise<void> {
    return this.trocarCapa.remover(tenantId);
  }
}
