import { SELF } from 'cloudflare:test';
import { it, expect } from 'vitest';
it('returns health JSON, not the SPA', async () => {
  const r = await SELF.fetch('http://example.test/api/health');
  expect(await r.json()).toEqual({ok:true});
});
it('rejects access without a session', async () => {
  const r = await SELF.fetch('http://example.test/api/tasks/a/status', {method:'PATCH'});
  expect(r.status).toBe(401);
});
