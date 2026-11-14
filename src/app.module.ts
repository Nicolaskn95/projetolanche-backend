import { Module } from '@nestjs/common';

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
    SaudeModule,
    AutenticacaoModule,
  ],
})
export class AppModule {}
