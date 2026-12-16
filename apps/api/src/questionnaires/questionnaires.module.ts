import { Module } from '@nestjs/common';
import { AdminQuestionnairesController, AssignedQuestionnairesController } from './questionnaires.controller.js';
import { QuestionnairesService } from './questionnaires.service.js';

@Module({ controllers: [AdminQuestionnairesController, AssignedQuestionnairesController], providers: [QuestionnairesService] })
export class QuestionnairesModule {}
