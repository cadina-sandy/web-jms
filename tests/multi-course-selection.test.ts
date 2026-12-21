import { test } from 'node:test';
import { execFileSync } from 'node:child_process';

test('selection persists across courses and selected actions use every marked ID', () => {
  execFileSync(process.execPath, ['tests/multi-course-selection.cjs'], { cwd: process.cwd(), stdio: 'pipe' });
});
