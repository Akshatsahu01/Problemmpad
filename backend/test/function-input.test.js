import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { buildExecutableSource } from '../src/utils.js';

for (const [language, command, flag, solution] of [
  ['javascript', process.execPath, '-e', 'function solve(a, b) { return [a, b]; }'],
  ['python', 'python', '-c', 'def solve(a, b): return [a, b]'],
]) {
  test(language + ' preserves function argument boundaries', () => {
    const program = buildExecutableSource(solution, language);
    for (const [input, args] of [
      ['[1, 2, 3, 4] 5', [[1, 2, 3, 4], 5]],
      ['[[1, 2], [3, 4]]\n"two words"', [[[1, 2], [3, 4]], 'two words']],
      ['[] {"name": "x y"}', [[], {name: 'x y'}]],
    ]) {
      const result = spawnSync(command, [flag, program], { input, encoding: 'utf8' });
      assert.equal(result.status, 0, result.error?.message || result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), args);
    }
    const invalid = spawnSync(command, [flag, program], {input: '[1, 2 5', encoding: 'utf8'});
    assert.match(invalid.stderr, /Invalid test input/);
  });
}
