import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';

// Only verifies the scaffold's package metadata. Replace/extend with real core tests.
describe('scaffold metadata', () => {
  it('is private and independently named', () => {
    expect(pkg.name).toBe('vfx-studio');
    expect(pkg.private).toBe(true);
  });
});
