import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyBrowserExecution} from './reporting.mjs';

// Authored execution metadata only: these tests never launch a browser.
const passed = () => ({kind: 'actual_browser_execution_record', status: 'PASS', exit_code: 0,
  checks: [{id: 'authored-check', status: 'PASS'}], counts: {PASS: 1, FAIL: 0, NOT_RUN: 0},
  environment: {browser_version: 'authored-test-version'}, infrastructure_errors: []});

test('reporting: launch errors, signals and missing JSON cannot become browser PASS', () => {
  assert.equal(classifyBrowserExecution({status: 0, error: new Error('spawnSync EPERM')}, passed()), 'BLOCKED');
  assert.equal(classifyBrowserExecution({status: 0, signal: 'SIGTERM'}, passed()), 'BLOCKED');
  assert.equal(classifyBrowserExecution({status: 0}, {status: 'BLOCKED', reason: 'No JSON'}), 'BLOCKED');
  assert.equal(classifyBrowserExecution({status: 0}, undefined), 'BLOCKED');
});

test('reporting: PASS requires coherent nonempty checks, counts, browser identity and infrastructure evidence', () => {
  assert.equal(classifyBrowserExecution({status: 0}, passed()), 'PASS');
  for (const changed of [
    {checks: []}, {checks: [null]}, {exit_code: 2}, {status: 'NOT_RUN'}, {counts: {PASS: 2, FAIL: 0, NOT_RUN: 0}},
    {checks: [{status: 'NOT_RUN'}], counts: {PASS: 0, FAIL: 0, NOT_RUN: 1}},
    {environment: {browser_version: null}}, {infrastructure_errors: [{phase: 'browser-close'}]},
    {report_write_error: {message: 'Evidence write failed'}},
  ]) assert.equal(classifyBrowserExecution({status: 0}, {...passed(), ...changed}), 'BLOCKED');
});

test('reporting: coherent NOT_RUN and FAIL stay distinct and contradicting exit codes are blocked', () => {
  const notRun = {...passed(), status: 'NOT_RUN', exit_code: 2, checks: [{status: 'NOT_RUN'}],
    counts: {PASS: 0, FAIL: 0, NOT_RUN: 1}, environment: {browser_version: null}};
  const failed = {...passed(), status: 'FAIL', exit_code: 1, checks: [{status: 'FAIL'}], counts: {PASS: 0, FAIL: 1, NOT_RUN: 0}};
  assert.equal(classifyBrowserExecution({status: 2}, notRun), 'NOT_RUN');
  assert.equal(classifyBrowserExecution({status: 1}, failed), 'FAIL');
  assert.equal(classifyBrowserExecution({status: 0}, notRun), 'BLOCKED');
  assert.equal(classifyBrowserExecution({status: 2}, failed), 'BLOCKED');
});
