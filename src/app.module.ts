import { Module } from '@nestjs/common';

import { AutenticacaoCompartilhadaModule } from './compartilhado/autenticacao/autenticacao-compartilhada.module';
import { BancoModule } from './compartilhado/banco/banco.module';
import { ConfiguracaoModule } from './compartilhado/configuracao/configuracao.module';
import { FilasModule } from './compartilhado/filas/filas.module';
import { TempoModule } from './compartilhado/tempo/tempo.module';
import { AutenticacaoModule } from './modulos/autenticacao/autenticacao.module';
import { SaudeModule } from './modulos/saude/saude.module';

@Module({
  imports: [
    ConfiguracaoModule,
    TempoModule,
    BancoModule,
    FilasModule,
    AutenticacaoCompartilhadaModule,
    SaudeModule,
    AutenticacaoModule,
  ],
})
export class AppModule {}
