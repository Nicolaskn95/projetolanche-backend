import { Module } from '@nestjs/common';

import { AutenticacaoCompartilhadaModule } from './compartilhado/autenticacao/autenticacao-compartilhada.module';
import { BancoModule } from './compartilhado/banco/banco.module';
import { ConfiguracaoModule } from './compartilhado/configuracao/configuracao.module';
import { CriptografiaModule } from './compartilhado/criptografia/criptografia.module';
import { AlertasModule } from './compartilhado/observabilidade/alertas.module';
import { FilasModule } from './compartilhado/filas/filas.module';
import { LimpezaImagensModule } from './compartilhado/imagens/limpeza-imagens.module';
import { LimiteRequisicoesModule } from './compartilhado/limite-requisicoes/limite-requisicoes.module';
import { TempoModule } from './compartilhado/tempo/tempo.module';
import { TokensModule } from './compartilhado/tokens/tokens.module';
import { AdministracaoModule } from './modulos/administracao/administracao.module';
import { AssinarPlanoModule } from './modulos/assinaturas/assinar-plano.module';
import { AssinaturasModule } from './modulos/assinaturas/assinaturas.module';
import { AutenticacaoModule } from './modulos/autenticacao/autenticacao.module';
import { CardapioModule } from './modulos/cardapio/cardapio.module';
import { CuponsModule } from './modulos/cupons/cupons.module';
import { EntregadoresModule } from './modulos/entregadores/entregadores.module';
import { EntregasModule } from './modulos/entregas/entregas.module';
import { LojasModule } from './modulos/lojas/lojas.module';
import { SessaoAtivaModule } from './modulos/autenticacao/sessao-ativa.module';
import { SituacaoPainelModule } from './modulos/lojas/situacao-painel.module';
import { PagamentosModule } from './modulos/pagamentos/pagamentos.module';
import { PedidosModule } from './modulos/pedidos/pedidos.module';
import { SaudeModule } from './modulos/saude/saude.module';
import { WhatsappModule } from './modulos/whatsapp/whatsapp.module';

@Module({
  imports: [
    ConfiguracaoModule,
    TempoModule,
    TokensModule,
    CriptografiaModule,
    BancoModule,
    FilasModule,
    AlertasModule,
    LimiteRequisicoesModule,
    AutenticacaoCompartilhadaModule,
    SaudeModule,
    AutenticacaoModule,
    AssinaturasModule,
    AssinarPlanoModule,
    AdministracaoModule,
    LojasModule,
    SituacaoPainelModule,
    SessaoAtivaModule,
    CardapioModule,
    CuponsModule,
    EntregadoresModule,
    EntregasModule,
    PagamentosModule,
    PedidosModule,
    WhatsappModule,
    LimpezaImagensModule,
  ],
})
export class AppModule {}
