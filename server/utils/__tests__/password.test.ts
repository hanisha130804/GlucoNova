/**
 * Unit tests for password hashing helpers (bcrypt wrapper).
 */

import { describe, it, expect } from 'vitest';
import { hashPassword, comparePassword } from '../password';

describe('password utils', () => {
  it('hashes a password into a bcrypt hash distinct from the plaintext', async () => {
    const hash = await hashPassword('s3cret!');
    expect(hash).not.toBe('s3cret!');
    expect(hash).toMatch(/^\$2[aby]\$/); // bcrypt hash prefix
  });

  it('produces different hashes for the same password (random salt)', async () => {
    const a = await hashPassword('samePassword');
    const b = await hashPassword('samePassword');
    expect(a).not.toBe(b);
  });

  it('comparePassword returns true for the correct password', async () => {
    const hash = await hashPassword('correct-horse');
    expect(await comparePassword('correct-horse', hash)).toBe(true);
  });

  it('comparePassword returns false for the wrong password', async () => {
    const hash = await hashPassword('correct-horse');
    expect(await comparePassword('battery-staple', hash)).toBe(false);
  });
});
