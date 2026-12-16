import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const suffix = randomUUID().slice(0, 8);
const admin = 'browser-admin-' + suffix;
const tester = 'browser-tester-' + suffix;
const other = 'browser-other-' + suffix;
const password = 'Browser-test-password-42';

test.beforeAll(() => {
  execFileSync(process.execPath, ['dist/create-admin.js'], {
    cwd: 'apps/api',
    env: { ...process.env, DATABASE_URL: process.env.QUESTIONIA_BROWSER_TEST_DATABASE_URL, QUESTION_IMAGE_DIR: '../../data/browser-test-images', QUESTIONIA_ADMIN_USERNAME: admin, QUESTIONIA_ADMIN_PASSWORD: password },
  });
});

async function login(page: Page, username: string) {
  await page.goto('/');
  await page.getByLabel('账号', { exact: true }).fill(username);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

test('从管理后台发布题库，测试人员重做后刷新逐题正误统计', async ({ browser, page }) => {
  await login(page, admin);
  await expect(page.getByRole('heading', { name: '问卷管理' })).toBeVisible();
  await page.getByRole('button', { name: '账号管理' }).click();
  for (const username of [tester, other]) {
    await page.getByLabel('账号', { exact: true }).fill(username);
    await page.getByLabel('初始密码').fill(password);
    await page.getByRole('button', { name: '创建账号' }).click();
    await expect(page.getByRole('row', { name: new RegExp(username) })).toBeVisible();
  }
  await page.getByRole('button', { name: '问卷管理' }).click();
  await page.getByLabel('题库 ZIP 文件').setInputFiles('examples/sample-json.zip');
  const imported = page.waitForResponse(response => response.url().endsWith('/api/admin/questionnaires/import'));
  await page.getByRole('button', { name: '导入题库' }).click();
  const response = await imported;
  expect(response.status(), await response.text()).toBe(201);
  const { id } = await response.json();
  const row = page.getByTestId('questionnaire-' + id);
  await row.getByRole('button', { name: '分配账号' }).click();
  await page.getByLabel(tester, { exact: true }).check();
  await page.getByRole('button', { name: '保存分配' }).click();
  await expect(row.getByText('1 人')).toBeVisible();
  await row.getByRole('button', { name: '发布' }).click();
  await expect(row.getByText('已发布')).toBeVisible();

  const testerContext = await browser.newContext();
  const testerPage = await testerContext.newPage();
  await login(testerPage, tester);
  await expect(testerPage.getByRole('heading', { name: '我的问卷' })).toBeVisible();
  await testerPage.reload();
  await expect(testerPage.getByRole('heading', { name: '我的问卷' })).toBeVisible();
  await expect(testerPage.getByRole('button', { name: '问卷管理' })).toHaveCount(0);
  const detail = await testerPage.request.get('/api/questionnaires/' + id);
  const { questions } = await detail.json();
  expect(questions[0]).not.toHaveProperty('correctOption');
  expect((await testerPage.request.get('/api/admin/questionnaires/' + id + '/statistics')).status()).toBe(403);
  expect((await testerPage.request.post('/api/admin/questionnaires/statistics/report', { data: { questionnaireIds: [id] } })).status()).toBe(403);
  expect((await testerPage.request.post('/api/admin/questionnaires/statistics/export', { data: { questionnaireIds: [id] } })).status()).toBe(403);

  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await login(otherPage, other);
  await expect(otherPage.getByText('目前没有分配给你的问卷。')).toBeVisible();
  expect((await otherPage.request.get('/api/questionnaires/' + id)).status()).toBe(404);
  expect((await otherPage.request.get('/api/questionnaires/' + id + '/questions/' + questions[0].id + '/image')).status()).toBe(404);
  expect((await otherPage.request.put('/api/questionnaires/' + id + '/questions/' + questions[0].id + '/answer', { data: { option: 'A' } })).status()).toBe(404);
  expect((await otherPage.request.post('/api/admin/questionnaires/import')).status()).toBe(403);
  await otherContext.close();

  async function stats(correct: number, incorrect: number) {
    await page.getByRole('button', { name: '结果统计' }).click();
    await page.getByTestId('stats-choice-' + id).getByRole('checkbox').check();
    await page.getByRole('button', { name: '查看统计' }).click();
    const first = page.getByTestId('stats-result-' + id).getByRole('row', { name: /第 1 题/ });
    const rate = correct + incorrect ? (correct / (correct + incorrect) * 100).toFixed(2) + '%' : '—';
    await expect(first.getByRole('cell')).toHaveText([String(correct), String(incorrect), rate]);
  }
  await stats(0, 0);
  await testerPage.getByRole('button', { name: '进入问卷' }).click();
  await expect(testerPage.getByRole('img')).toHaveJSProperty('complete', true);
  expect(await testerPage.getByRole('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await testerPage.getByRole('button', { name: '下一题' }).click();
  await testerPage.getByRole('button', { name: '提交答卷' }).click();
  await expect(testerPage.getByRole('alert')).toHaveText('请完成全部题目后提交');
  await testerPage.getByRole('radio', { name: 'A', exact: true }).check();
  await testerPage.getByRole('button', { name: '下一题' }).click();
  await testerPage.getByRole('button', { name: '上一题' }).click();
  await expect(testerPage.getByRole('radio', { name: 'A', exact: true })).toBeChecked();
  await testerPage.getByRole('radio', { name: 'B', exact: true }).check();
  await testerPage.getByRole('button', { name: '下一题' }).click();
  await testerPage.getByRole('radio', { name: 'C', exact: true }).check();
  await testerPage.getByRole('button', { name: '提交答卷' }).click();
  await expect(testerPage.getByRole('status')).toContainText('已提交');
  await expect(testerPage.getByText('答对人数')).toHaveCount(0);
  await stats(1, 0);

  await testerPage.getByRole('button', { name: '重做或继续' }).click();
  await expect(testerPage.getByRole('radio', { name: 'B', exact: true })).not.toBeChecked();
  await testerPage.getByRole('radio', { name: 'D', exact: true }).check();
  await testerPage.getByRole('button', { name: '下一题' }).click();
  await testerPage.getByRole('button', { name: '提交答卷' }).click();
  await expect(testerPage.getByRole('alert')).toHaveText('请完成全部题目后提交');
  await stats(1, 0);
  await testerPage.getByRole('radio', { name: 'C', exact: true }).check();
  await testerPage.getByRole('button', { name: '提交答卷' }).click();
  await expect(testerPage.getByRole('status')).toContainText('已提交');
  await stats(0, 1);
  const second = await page.request.get('/api/admin/users');
  const accounts = await second.json() as { id: string; username: string }[];
  const userIds = accounts.filter(account => [tester, other].includes(account.username)).map(account => account.id);
  expect(userIds).toHaveLength(2);
  expect((await page.request.put('/api/admin/questionnaires/' + id + '/assignments', { data: { userIds } })).status()).toBe(200);
  await stats(0, 1);
  const secondContext = await browser.newContext();
  const secondLogin = await secondContext.request.post('http://127.0.0.1:35181/api/auth/login', { data: { username: other, password } });
  expect(secondLogin.status()).toBe(200);
  for (const [index, option] of ['B', 'C'].entries()) {
    expect((await secondContext.request.put('http://127.0.0.1:35181/api/questionnaires/' + id + '/questions/' + questions[index].id + '/answer', { data: { option } })).status()).toBe(200);
  }
  expect((await secondContext.request.post('http://127.0.0.1:35181/api/questionnaires/' + id + '/submit')).status()).toBe(200);
  await secondContext.close();
  await stats(1, 1);
  await page.getByRole('button', { name: '问卷管理' }).click();
  await row.getByRole('button', { name: '关闭' }).click();
  await expect(row.getByText('已关闭')).toBeVisible();
  expect((await testerPage.request.post('/api/questionnaires/' + id + '/submit')).status()).toBe(404);
  await stats(1, 1);

  const secondImport = await page.request.post('/api/admin/questionnaires/import', { multipart: {
    file: { name: 'sample-xml.zip', mimeType: 'application/zip', buffer: await readFile('examples/sample-xml.zip') },
  } });
  expect(secondImport.status()).toBe(201);
  const { id: secondId } = await secondImport.json() as { id: string };
  expect((await page.request.put('/api/admin/questionnaires/' + secondId + '/assignments', { data: { userIds: [userIds[0]] } })).status()).toBe(200);
  await page.reload();
  await page.getByRole('button', { name: '结果统计' }).click();
  const choices = page.getByRole('region', { name: '选择问卷' });
  await expect(choices.getByRole('button', { name: '查看统计' })).toBeDisabled();
  const single = page.waitForEvent('download');
  await page.getByTestId('stats-choice-' + id).getByRole('button', { name: '导出 CSV' }).click();
  const singleDownload = await single;
  expect(singleDownload.suggestedFilename()).toMatch(/\.csv$/);
  const singleCsv = await readFile(await singleDownload.path(), 'utf8');
  expect(singleCsv).toContain('总体,,,,3,1,4,75.00%');
  expect(singleCsv).toContain('逐题,' + id + ',');
  expect(singleCsv).not.toContain(secondId);

  await choices.getByRole('button', { name: '全选', exact: true }).click();
  await expect(page.getByTestId('stats-choice-' + id).getByRole('checkbox')).toBeChecked();
  await expect(page.getByTestId('stats-choice-' + secondId).getByRole('checkbox')).toBeChecked();
  await choices.getByRole('button', { name: '清空选择' }).click();
  await expect(choices.getByRole('button', { name: '导出所选 CSV' })).toBeDisabled();
  await page.getByTestId('stats-choice-' + id).getByRole('checkbox').check();
  await page.getByTestId('stats-choice-' + secondId).getByRole('checkbox').check();
  await choices.getByRole('button', { name: '查看统计' }).click();
  await expect(page.getByRole('heading', { name: '总体正确率 75.00%' })).toBeVisible();
  await expect(page.getByTestId('stats-result-' + secondId)).toContainText('问卷正确率 —');
  const batch = page.waitForEvent('download');
  await choices.getByRole('button', { name: '导出所选 CSV' }).click();
  const batchCsv = await readFile(await (await batch).path(), 'utf8');
  expect(batchCsv).toContain('总体,,,,3,1,4,75.00%');
  expect(batchCsv).toContain('逐题,' + id + ',');
  expect(batchCsv).toContain('逐题,' + secondId + ',');
  await testerContext.close();
});
