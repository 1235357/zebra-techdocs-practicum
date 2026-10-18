/** Classify observed browser evidence; a child exit code alone is insufficient. */
export function classifyBrowserExecution(result, details) {
  if (result.error || result.signal || !details || details.kind !== 'actual_browser_execution_record' ||
      details.exit_code !== result.status || !Array.isArray(details.checks) || !details.checks.length) return 'BLOCKED';
  const states = ['PASS', 'FAIL', 'NOT_RUN'];
  if (details.checks.some(check => !check || typeof check !== 'object' || !states.includes(check.status))) return 'BLOCKED';
  const counts = Object.fromEntries(states.map(status => [status, details.checks.filter(check => check.status === status).length]));
  if (states.some(status => details.counts?.[status] !== counts[status])) return 'BLOCKED';
  if (result.status === 2 && details.status === 'NOT_RUN' && counts.NOT_RUN === details.checks.length) return 'NOT_RUN';
  if (result.status === 1 && details.status === 'FAIL') return 'FAIL';
  if (result.status === 0 && details.status === 'PASS' && counts.PASS === details.checks.length &&
      typeof details.environment?.browser_version === 'string' && details.environment.browser_version.trim() &&
      Array.isArray(details.infrastructure_errors) && !details.infrastructure_errors.length && !details.report_write_error) return 'PASS';
  return 'BLOCKED';
}
