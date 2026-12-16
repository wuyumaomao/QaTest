-- CreateTable
CREATE TABLE "DraftAnswer" (
    "userId" TEXT NOT NULL,
    "questionnaireId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "selectedOption" "Option" NOT NULL,

    CONSTRAINT "DraftAnswer_pkey" PRIMARY KEY ("userId","questionId")
);

-- CreateIndex
CREATE INDEX "DraftAnswer_questionnaireId_questionId_idx" ON "DraftAnswer"("questionnaireId", "questionId");

-- AddForeignKey
ALTER TABLE "DraftAnswer" ADD CONSTRAINT "DraftAnswer_userId_questionnaireId_fkey" FOREIGN KEY ("userId", "questionnaireId") REFERENCES "Assignment"("userId", "questionnaireId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftAnswer" ADD CONSTRAINT "DraftAnswer_questionId_questionnaireId_fkey" FOREIGN KEY ("questionId", "questionnaireId") REFERENCES "Question"("id", "questionnaireId") ON DELETE CASCADE ON UPDATE CASCADE;
