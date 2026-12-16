import { defineConfig } from '@playwright/test';

const databaseUrl = process.env.QUESTIONIA_BROWSER_TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_browser_test')) {
  throw new Error('请设置 QUESTIONIA_BROWSER_TEST_DATABASE_URL，数据库名须以 _browser_test 结尾。');
}
const apiPort = 33081;
const webPort = 35181;
const executable = process.env.QUESTIONIA_BROWSER_EXECUTABLE;
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 45_000,
  use: { baseURL: 'http://127.0.0.1:' + webPort, launchOptions: executable ? { executablePath: executable } : {} },
  webServer: [
    { command: 'pnpm --filter api start:prod', port: apiPort, env: { DATABASE_URL: databaseUrl, PORT: String(apiPort), PUBLIC_ORIGIN: 'http://127.0.0.1:' + webPort, QUESTION_IMAGE_DIR: '../../data/browser-test-images' } },
    { command: 'pnpm --filter web dev --host 127.0.0.1 --port ' + webPort + ' --strictPort', port: webPort, env: { QUESTIONIA_API_TARGET: 'http://127.0.0.1:' + apiPort } },
  ],
});
