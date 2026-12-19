import { describe, expect, it } from 'vitest';
import { analyzerQuestion, readReview, readSuggestion, readVerdict } from './riskAnalyzer.js';

describe("reading the risk analyzer's answer", () => {
  it('takes a well-formed answer either way', () => {
    expect(readVerdict({ high: false, reason: 'Only lists buckets.' })).toEqual({
      high: false,
      reason: 'Only lists buckets.',
    });
    expect(readVerdict({ high: true, reason: 'Restarts the production app.' }).high).toBe(true);
  });
  it('treats anything it cannot read as high risk', () => {
    expect(readVerdict(null).high).toBe(true);
    expect(readVerdict({ high: 'no', reason: 'x' }).high).toBe(true);
    expect(readVerdict({ high: false, reason: '' }).high).toBe(true);
  });
});

describe("reading the independent reviewer's answer", () => {
  it('takes allow and deny with a reason', () => {
    expect(readReview({ verdict: 'allow', reason: 'As asked.' })).toEqual({
      verdict: 'allow',
      reason: 'As asked.',
    });
    expect(readReview({ verdict: 'deny', reason: 'Wrong host.' }).verdict).toBe('deny');
  });
  it('passes anything else to the operator', () => {
    expect(readReview({ verdict: 'allow', reason: '' }).verdict).toBe('operator');
    expect(readReview({ verdict: 'yes', reason: 'x' }).verdict).toBe('operator');
    expect(readReview(undefined).verdict).toBe('operator');
    expect(readReview({ verdict: 'operator', reason: 'Too big to pass.' })).toEqual({
      verdict: 'operator',
      reason: 'Too big to pass.',
    });
  });
});

describe('reading a suggested exemption', () => {
  const answer = {
    suggest: true,
    name: 'Listing S3 buckets',
    pattern: '^aws\\s+s3\\s+ls\\b',
    reason: 'Allowed twice; it only lists.',
  };
  it('takes one that covers what was allowed and nothing that was denied', () => {
    expect(readSuggestion(answer, 'aws s3 ls s3://logs', ['aws s3 rm s3://logs/x'])).toEqual({
      name: 'Listing S3 buckets',
      pattern: '^aws\\s+s3\\s+ls\\b',
      reason: 'Allowed twice; it only lists.',
    });
  });
  it('drops one that does not cover the action just allowed', () => {
    expect(readSuggestion(answer, 'aws ec2 describe-instances', [])).toBeNull();
  });
  it('drops one that would cover something the operator denied', () => {
    expect(
      readSuggestion({ ...answer, pattern: '^aws\\s+s3\\b' }, 'aws s3 ls', ['aws s3 rm s3://x']),
    ).toBeNull();
  });
  it('drops one whose pattern does not compile, and takes no for an answer', () => {
    expect(readSuggestion({ ...answer, pattern: '(' }, 'aws s3 ls', [])).toBeNull();
    expect(readSuggestion({ ...answer, suggest: false }, 'aws s3 ls', [])).toBeNull();
    expect(readSuggestion(null, 'aws s3 ls', [])).toBeNull();
  });
});

describe('what the risk analyzer is shown', () => {
  it('sets out the rule, what is on record and the action', () => {
    const text = analyzerQuestion({
      rule: { name: 'Remote shell', reason: 'Reaches another machine.' },
      tool: 'Bash',
      action: 'ssh ubuntu@hub.example.com uptime',
      around: {
        project: 'core',
        cwd: '/work/t1',
        environments: [
          { name: 'test', needsApproval: false },
          { name: 'production', needsApproval: true },
        ],
        targets: [{ name: 'core-test', environment: 'test', host: 'hubtest.example.com' }],
        connections: [{ name: 'sentry', command: 'sentry' }],
      },
    });
    expect(text).toContain('<environment name="production" needs-approval="yes"/>');
    expect(text).toContain(
      '<deploy-target name="core-test" environment="test" host="hubtest.example.com"/>',
    );
    expect(text).toContain('<action tool="Bash">\nssh ubuntu@hub.example.com uptime');
  });
});
