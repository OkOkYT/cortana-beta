// Plain-text test reporter: [OK] / [FAIL] instead of the default symbols.
module.exports = async function* (source) {
  let passed = 0;
  let failed = 0;

  for await (const event of source) {
    const { type, data } = event;
    if (type === 'test:pass' && data.nesting === 0) {
      passed += 1;
      yield `[OK] ${data.name}\n`;
    } else if (type === 'test:fail' && data.nesting === 0) {
      failed += 1;
      yield `[FAIL] ${data.name}\n`;
      const error = data.details && data.details.error;
      if (error && error.message) yield `  ${error.message.split('\n')[0]}\n`;
    } else if (type === 'test:summary') {
      passed = data.counts.passed;
      failed = data.counts.failed;
    }
  }

  yield `\n${passed} passed, ${failed} failed\n`;
};
