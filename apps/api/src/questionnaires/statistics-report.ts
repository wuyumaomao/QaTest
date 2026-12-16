export type QuestionCounts = { position: number; correct: number; incorrect: number };
export type QuestionnaireStatistics = { id: string; title: string; rows: QuestionCounts[] };

function totals(correct: number, incorrect: number) {
  const total = correct + incorrect;
  return { correct, incorrect, total, accuracy: total === 0 ? null : correct / total };
}

type Totals = ReturnType<typeof totals>;

function summarize(rows: Pick<Totals, 'correct' | 'incorrect'>[]) {
  let correct = 0;
  let incorrect = 0;
  for (const row of rows) {
    correct += row.correct;
    incorrect += row.incorrect;
  }
  return totals(correct, incorrect);
}

export function buildStatisticsReport(statistics: QuestionnaireStatistics[]) {
  const questionnaires = statistics.map(({ id, title, rows }) => ({
    id, title, summary: summarize(rows),
    rows: rows.map(row => ({ position: row.position, ...totals(row.correct, row.incorrect) })),
  }));
  return { overall: summarize(questionnaires.map(item => item.summary)), questionnaires };
}

function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
}

// Titles originate in uploaded manifests. Keep spreadsheet programs from interpreting them as formulas.
function spreadsheetText(title: string) {
  return /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(title) ? "'" + title : title;
}

export function statisticsCsv(report: ReturnType<typeof buildStatisticsReport>) {
  const lines = ['范围,问卷ID,问卷名称,题号,答对次数,答错次数,总作答次数,正确率'];
  function add(scope: string, id: string, title: string, position: number | '', counts: Totals) {
    const accuracy = counts.accuracy === null ? '' : (counts.accuracy * 100).toFixed(2) + '%';
    lines.push([scope, id, spreadsheetText(title), position, counts.correct, counts.incorrect, counts.total, accuracy]
      .map(value => csvCell(String(value))).join(','));
  }

  add('总体', '', '', '', report.overall);
  for (const item of report.questionnaires) {
    add('问卷', item.id, item.title, '', item.summary);
    for (const row of item.rows) add('逐题', item.id, item.title, row.position, row);
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
