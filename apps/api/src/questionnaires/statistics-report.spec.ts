import { buildStatisticsReport, statisticsCsv } from './statistics-report.js';

const statistics = [
  { id: 'one', title: '=示例,"一"', rows: [{ position: 1, correct: 2, incorrect: 0 }] },
  { id: 'two', title: '示例二', rows: [{ position: 1, correct: 1, incorrect: 3 }, { position: 2, correct: 0, incorrect: 0 }] },
];

it('按作答次数计算总体正确率，无作答时返回空值', () => {
  const report = buildStatisticsReport(statistics);
  expect(report.overall).toEqual({ correct: 3, incorrect: 3, total: 6, accuracy: 0.5 });
  expect(report.questionnaires.map(item => item.summary.accuracy)).toEqual([1, 0.25]);
  expect(report.questionnaires[1].rows[1].accuracy).toBeNull();
  expect(buildStatisticsReport([{ id: 'empty', title: '空', rows: [] }]).overall.accuracy).toBeNull();
});

it('将汇总和明细导出为 UTF-8 CSV，并安全编码标题', () => {
  const csv = statisticsCsv(buildStatisticsReport(statistics));
  expect(csv.startsWith('\uFEFF范围,问卷ID,问卷名称,题号,答对次数,答错次数,总作答次数,正确率\r\n')).toBe(true);
  expect(csv).toContain('总体,,,,3,3,6,50.00%\r\n');
  expect(csv).toContain('逐题,one,"\'=示例,""一""",1,2,0,2,100.00%\r\n');
  expect(csv).toContain('逐题,two,示例二,2,0,0,0,\r\n');
});
