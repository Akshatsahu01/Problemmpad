export function normalizeOutput(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\t ]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

export function judgeStatus(results) {
  if (results.length && results.every((result) => result.passed)) return 'Accepted';
  if (results.some((result) => result.compileError)) return 'Compile Error';
  if (results.some((result) => result.runtimeError)) return 'Runtime Error';
  return 'Wrong Answer';
}

export function selectExecutionCases(tests, submit, testIds) {
  return tests.filter((testCase) =>
    submit
      ? testCase.source === 'manual' || testCase.verified
      : testCase.visibility === 'sample' || !testIds || testIds.includes(String(testCase.id))
  );
}

function generatedInputLayout(problem = {}) {
  const sample = problem.tests?.find((testCase) =>
    testCase.source !== 'ai' && testCase.visibility === 'sample' && typeof testCase.input === 'string' && testCase.input.trim()
  )?.input.trim().replace(/\r\n?/g, '\n');
  if (sample) {
    if (sample.startsWith('{')) return 'json-object';
    if (/^\[[^\]\n]*\][^\S\n]+\S+$/.test(sample)) return 'bracket-inline';
    if (/^\[[^\]\n]*\]\s*\n\s*\S+$/.test(sample)) return 'bracket-lines';
    const lines = sample.split('\n').map((line) => line.trim());
    if (lines.length === 3 && /^\d+$/.test(lines[0]) && lines[1].split(/\s+/).length === Number(lines[0]) && /^\S+$/.test(lines[2])) return 'count-lines';
    if (lines.length === 2 && lines[0].split(/\s+/).length > 1 && /^\S+$/.test(lines[1])) return 'array-lines';
    return 'other-sample';
  }
  if (/\bjson\b|\bobject\b/i.test(problem.inputFormat || '')) return 'json-object';
  const description = `${problem.inputFormat || ''} ${problem.statement || ''}`;
  return /\barray\b/i.test(description) && /\btarget\b/i.test(description) ? 'bracket-inline' : null;
}

function arrayAndTarget(value) {
  let object = value;
  if (typeof value === 'string' && value.trim().startsWith('{')) {
    try { object = JSON.parse(value); } catch { return null; }
  }
  if (!object || typeof object !== 'object' || Array.isArray(object)) return null;
  const arrays = Object.entries(object).filter(([, item]) => Array.isArray(item));
  if (arrays.length !== 1 || !arrays[0][1].every((item) => typeof item === 'number' || typeof item === 'string')) return null;
  const scalars = Object.entries(object).filter(([, item]) => typeof item === 'number' || typeof item === 'string');
  const target = scalars.find(([key]) => /^(target|key|search|value|x|k)$/i.test(key)) || (scalars.length === 1 ? scalars[0] : null);
  return target ? { array: arrays[0][1], target: target[1] } : null;
}

function matchesSampleType(value, sample) {
  if (Array.isArray(sample)) {
    return Array.isArray(value) && (!sample.length ||
      value.every(item => sample.some(example => matchesSampleType(item, example))));
  }
  if (sample === null || value === null) return value === sample;
  if (typeof sample === 'object') {
    return typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(sample).every(key => Object.hasOwn(value, key) && matchesSampleType(value[key], sample[key]));
  }
  return typeof sample === typeof value;
}

export function normalizeGeneratedInput(value, problem = {}) {
  const input = typeof value === 'string' ? value : JSON.stringify(value);
  if (typeof input !== 'string') return null;
  const layout = generatedInputLayout(problem);
  const samples = (problem.tests || []).filter(t => t.source !== 'ai' && t.visibility === 'sample');
  if (layout === 'json-object' || layout === 'other-sample') {
    const examples = samples.filter(t => /^[\[{"]/.test(t.input.trim()));
    if (examples.length || layout === 'json-object') {
      try {
        const args = readFunctionInput(input, true);
        if (layout === 'json-object' && !(args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]))) return null;
        if (examples.length && !examples.some(t => {
          const sample = readFunctionInput(t.input, true);
          return args.length === sample.length && args.every((arg, i) => matchesSampleType(arg, sample[i]));
        })) return null;
      } catch { return null; }
    }
  }
  if (!layout || layout === 'json-object') return input;
  const trimmed = input.trim().replace(/\r\n?/g, '\n');
  const parts = arrayAndTarget(value);
  if (parts) {
    const bracket = JSON.stringify(parts.array);
    const values = parts.array.join(' ');
    if (layout === 'bracket-inline' || layout === 'bracket-lines') {
      return normalizeGeneratedInput(bracket + ' ' + JSON.stringify(parts.target), problem);
    }
    if (layout === 'count-lines') return `${parts.array.length}\n${values}\n${parts.target}`;
    if (layout === 'array-lines') return `${values}\n${parts.target}`;
  }
  if (trimmed.startsWith('{')) return null;
  if (layout === 'bracket-inline' || layout === 'bracket-lines') {
    try {
      const args = readFunctionInput(trimmed, true);
      if (args.length !== 2 || !Array.isArray(args[0]) || args[1] === null || typeof args[1] === 'object') return null;
      if (samples.length && !samples.some(t => {
        const example = readFunctionInput(t.input, true);
        return example.length === 2 && args.every((arg, i) => matchesSampleType(arg, example[i]));
      })) return null;
      return JSON.stringify(args[0]) + (layout === 'bracket-lines' ? '\n' : ' ') + JSON.stringify(args[1]);
    } catch { return null; }
  }
  if (layout === 'count-lines') {
    const lines = trimmed.split('\n').map((line) => line.trim());
    return lines.length === 3 && /^\d+$/.test(lines[0]) && lines[1].split(/\s+/).length === Number(lines[0]) && /^\S+$/.test(lines[2]) ? trimmed : null;
  }
  if (layout === 'array-lines') return /^\S+(?:\s+\S+)+\n\s*\S+$/.test(trimmed) ? trimmed : null;
  return input;
}

export function buildTestGenerationPrompt(problem) {
  const samples = problem.tests?.filter((testCase) => testCase.source !== 'ai' && testCase.visibility === 'sample').slice(0, 2).map((testCase) => ({ input: testCase.input, expectedOutput: testCase.expectedOutput })) || [];
  const existingInputs = problem.tests?.filter((testCase) => testCase.source === 'ai').slice(-12).map((testCase) => testCase.input.slice(0, 300)) || [];
  const formatRule = samples.length
    ? `Match the exact raw stdin layout of these handwritten sample cases (line count, separators, and array notation): ${JSON.stringify(samples)}.`
    : generatedInputLayout(problem) === 'bracket-inline'
      ? 'For an array and target, use a bracketed array, one space, then the target. Example input: [1,2,3,4,5] 3.'
      : 'Follow the stated input format exactly. Input must be the raw stdin text used by a solution.';
  return `Create up to 8 candidate test cases for this DSA problem. Return a JSON array of objects with input, expectedOutput, and description strings. The input field is raw stdin, not a JSON object describing variables. Do not write keys such as array, arr, nums, or target inside input unless the sample stdin itself uses a JSON object. ${formatRule} Avoid repeating these existing inputs: ${JSON.stringify(existingInputs)}. ExpectedOutput is the exact stdout text; candidates are unverified and must be reviewed. Problem: ${JSON.stringify({ title: problem.title, statement: problem.statement, inputFormat: problem.inputFormat, outputFormat: problem.outputFormat, constraints: problem.constraints, signature: problem.signature, language: problem.language })}`;
}

export function normalizeGeneratedTests(candidates, problem = {}) {
  if (candidates && !Array.isArray(candidates) && typeof candidates === 'object') {
    candidates = candidates.testCases ?? candidates.test_cases ?? candidates.tests ?? candidates.cases;
  }
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 8) return null;
  const toText = (value) =>
    typeof value === 'string' ? value : JSON.stringify(value);
  const normalized = candidates.map((candidate) => {
    if (!candidate || typeof candidate !== 'object') return null;
    const rawInput = candidate.input ?? candidate.stdin;
    const rawOutput = candidate.expectedOutput ?? candidate.expected_output ?? candidate.expected ?? candidate.output ?? candidate.stdout;
    if (rawInput === undefined || rawOutput === undefined) return null;
    const input = normalizeGeneratedInput(rawInput, problem);
    const expectedOutput = toText(rawOutput);
    if (typeof input !== 'string' || typeof expectedOutput !== 'string' || input.length > 50000 || expectedOutput.length > 50000) return null;
    return {
      input,
      expectedOutput,
      description: typeof candidate.description === 'string' ? candidate.description.slice(0, 500) : '',
    };
  });
  return normalized.every(Boolean) ? normalized : null;
}

// Embedded in the submitted JavaScript runner, so keep this function self-contained.
function readFunctionInput(raw, strictArguments = false) {
  const values = [];
  let start = 0;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let i = 0; i <= raw.length; i++) {
    const ch = raw[i];
    if (i === raw.length || (!quoted && depth === 0 && /\s/.test(ch))) {
      const token = raw.slice(start, i);
      if (token) {
        try {
          values.push(JSON.parse(token));
        } catch {
          if (strictArguments || /^[\[{" ]/.test(token)) throw new Error('Invalid test input. Check brackets and quotes in each argument.');
          values.push(token);
        }
      }
      start = i + 1;
    } else if (quoted) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') depth--;
  }
  return strictArguments || values.length !== 1 ? values : values[0];
}

export function buildExecutableSource(code, language) {
  if (language === 'python' && /^\s*(?:class\s+Solution\b|def\s+solve\s*\()/m.test(code) && !/^\s*if\s+__name__\s*==\s*["']__main__["']\s*:/m.test(code)) {
    return `${code}\n\n# ProblemPad function-style runner\nimport contextlib as _cv_contextlib\nimport inspect as _cv_inspect\nimport io as _cv_io\nimport json as _cv_json\nimport sys as _cv_sys\n\n_cv_raw = _cv_sys.stdin.read()\ntry:\n    _cv_data = _cv_json.loads(_cv_raw)\nexcept Exception:\n    _cv_parts = []\n    _cv_decoder = _cv_json.JSONDecoder()\n    _cv_remaining = _cv_raw.strip()\n    while _cv_remaining:\n        try:\n            _cv_value, _cv_end = _cv_decoder.raw_decode(_cv_remaining)\n            if _cv_end < len(_cv_remaining) and not _cv_remaining[_cv_end].isspace():\n                raise ValueError('Expected whitespace between inputs')\n            _cv_parts.append(_cv_value)\n            _cv_remaining = _cv_remaining[_cv_end:].lstrip()\n        except ValueError:\n            if _cv_remaining.startswith(('[', '{', '"')):\n                raise ValueError('Invalid test input. Check brackets and quotes in each argument.') from None\n            _cv_token = _cv_remaining.split(None, 1)\n            _cv_parts.append(_cv_token[0])\n            _cv_remaining = _cv_token[1] if len(_cv_token) > 1 else ''\n    _cv_data = _cv_parts[0] if len(_cv_parts) == 1 else _cv_parts\n_cv_fn = Solution().solve if 'Solution' in globals() and hasattr(Solution, 'solve') else globals().get('solve')\nif _cv_fn is None:\n    raise RuntimeError('Define Solution.solve(...) or solve(...) so ProblemPad can run this solution.')\n_cv_params = [p for p in _cv_inspect.signature(_cv_fn).parameters.values() if p.name not in ('self', 'cls') and p.kind in (_cv_inspect.Parameter.POSITIONAL_ONLY, _cv_inspect.Parameter.POSITIONAL_OR_KEYWORD)]\n_cv_required = sum(p.default is _cv_inspect.Parameter.empty for p in _cv_params)\nif isinstance(_cv_data, dict):\n    _cv_names = {p.name for p in _cv_params}\n    _cv_args = [] if not _cv_params else ([_cv_data] if len(_cv_params) <= 1 and not _cv_names.issubset(_cv_data) else [])\n    _cv_kwargs = {k: v for k, v in _cv_data.items() if k in _cv_names}\n    if not _cv_args and len(_cv_kwargs) < _cv_required:\n        _cv_args = list(_cv_data.values())\n        _cv_kwargs = {}\nelif isinstance(_cv_data, list) and _cv_required > 1:\n    _cv_args, _cv_kwargs = _cv_data, {}\nelse:\n    _cv_args, _cv_kwargs = ([] if not _cv_params else [_cv_data]), {}\n_cv_capture = _cv_io.StringIO()\nwith _cv_contextlib.redirect_stdout(_cv_capture):\n    _cv_result = _cv_fn(*_cv_args, **_cv_kwargs)\n_cv_printed = _cv_capture.getvalue()\nif _cv_printed:\n    _cv_sys.stdout.write(_cv_printed)\nelif _cv_result is not None:\n    if isinstance(_cv_result, str):\n        _cv_sys.stdout.write(_cv_result)\n    else:\n        _cv_sys.stdout.write(_cv_json.dumps(_cv_result, separators=(',', ':')))\n`;
  }
  if (language === 'javascript' && /(?:function\s+solve\s*\(|(?:const|let|var)\s+solve\s*=|class\s+Solution\b)/.test(code) && !/^\s*if\s*\(\s*require\.main\s*===\s*module\s*\)/m.test(code)) {
    return `${code}\n\n// ProblemPad function-style runner\n(async () => {\n  const _cvRaw = require('fs').readFileSync(0, 'utf8');\n  const _cvData = (${readFunctionInput.toString()})(_cvRaw);\n  const _cvFn = typeof solve === 'function' ? solve : (typeof Solution !== 'undefined' ? new Solution().solve : null);\n  if (typeof _cvFn !== 'function') throw new Error('Define solve(...) so ProblemPad can run this solution.');\n  const _cvArgs = Array.isArray(_cvData) && _cvFn.length > 1 ? _cvData : [_cvData];\n  const _cvLogs = [];\n  const _cvOldLog = console.log;\n  console.log = (...args) => _cvLogs.push(require('util').format(...args));\n  try {\n    const _cvResult = await _cvFn(..._cvArgs);\n    if (_cvLogs.length) process.stdout.write(_cvLogs.join('\\n'));\n    else if (_cvResult !== undefined && _cvResult !== null) process.stdout.write(typeof _cvResult === 'string' ? _cvResult : JSON.stringify(_cvResult));\n  } finally { console.log = _cvOldLog; }\n})().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });\n`;
  }
  return code;
}
