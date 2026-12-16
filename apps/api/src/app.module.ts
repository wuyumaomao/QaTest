import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AdministratorPolicy } from './auth/administrator.policy.js';
import { QuestionnairesModule } from './questionnaires/questionnaires.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AuthorizationModule.forRoot({ policies: [AdministratorPolicy] }),
    UsersModule,
    QuestionnairesModule,
    HealthModule,
  ],
})
export class AppModule {}
