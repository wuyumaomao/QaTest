import { HealthController } from './health.controller.js';

it('checks database reachability before reporting healthy', async () => {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ result: 1 }]) };
  const controller = new HealthController(prisma as never);
  await expect(controller.check()).resolves.toEqual({ status: 'ok' });
  expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  prisma.$queryRaw.mockRejectedValueOnce(new Error('database unavailable'));
  await expect(controller.check()).rejects.toThrow('database unavailable');
});
