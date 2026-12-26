import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildAppContext } from '../src/context';

describe('api boot', () => {
  it('boots with empty module list and serves readyz', async () => {
    const built = await buildAppContext({
      NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL!, MIGRATIONS_ROOT: process.cwd(),
      UPLOAD_DIR: `${process.cwd()}/.tmp-test-uploads`, LOG_LEVEL: 'silent', ENABLED_MODULES: '',
    }, []);
    expect((await request(built.app).get('/readyz')).status).toBe(200);
    await built.shutdown();
  });
});
