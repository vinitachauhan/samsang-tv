import { test } from '@playwright/test';
import { STATE } from './global-setup.js';

// The refresh cookie rotates on every use and a reused (old) cookie revokes the whole login
// chain (security feature). So after each test, write the *rotated* cookie back to the
// storage file - the next test then starts from a valid session. Requires workers = 1.
export function useSession(role) {
  const file = STATE[role];
  test.use({ storageState: file });
  test.afterEach(async ({ context }) => {
    await context.storageState({ path: file });
  });
}
