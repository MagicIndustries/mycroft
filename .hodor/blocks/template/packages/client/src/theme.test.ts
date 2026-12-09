import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The theme contract (docs: theming): Tailwind silently emits utilities
 * for unknown variables — a missing token doesn't error, it renders as
 * nothing (the invisible-context-menu bug). This test makes the token set
 * a hard contract: every L1/L2 token must be defined in :root, mapped in
 * @theme, and (for L1 colors) redefined for dark mode.
 */

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'index.css'), 'utf8');

const L1_COLORS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
  'success',
  'success-foreground',
  'warning',
  'warning-foreground',
  'border',
  'input',
  'ring',
];
const L1_FONTS = ['font-sans', 'font-heading', 'font-mono'];
const L2_FIELD = [
  'field-bg',
  'field-fg',
  'field-border',
  'field-placeholder',
  'field-ring',
  'field-label',
  'field-help',
  'field-error',
  'field-ok',
  'field-radius',
  'field-pad-x',
  'field-pad-y',
  'field-gap',
];

// Anchored to line starts — ':root'/'.dark' also appear inside comments.
const at = (pattern: RegExp) => css.search(pattern);
const rootBlock = css.slice(at(/^:root \{/m), at(/^\.dark \{/m));
const darkBlock = css.slice(at(/^\.dark \{/m), at(/^@theme/m));
const themeBlock = css.slice(at(/^@theme/m));

describe('theme contract', () => {
  it('defines every L1 token in :root', () => {
    const missing = [...L1_COLORS, ...L1_FONTS].filter(
      (token) => !rootBlock.includes(`--${token}:`),
    );
    expect(missing).toEqual([]);
  });

  it('defines every L2 field token in :root', () => {
    const missing = L2_FIELD.filter((token) => !rootBlock.includes(`--${token}:`));
    expect(missing).toEqual([]);
  });

  it('redefines every L1 color for dark mode (L2 follows by reference)', () => {
    const missing = L1_COLORS.filter((token) => !darkBlock.includes(`--${token}:`));
    expect(missing).toEqual([]);
  });

  it('maps every color token into @theme so the utilities exist', () => {
    const colorTokens = [
      ...L1_COLORS,
      ...L2_FIELD.filter((token) => !/(radius|pad|gap)/.test(token)),
    ];
    const missing = colorTokens.filter((token) => !themeBlock.includes(`--color-${token}:`));
    expect(missing).toEqual([]);
  });

  it('L2 tokens derive from L1 (the inheritance contract)', () => {
    // Spot the load-bearing derivations; a theme may override, the
    // TEMPLATE must inherit.
    for (const [l2, l1] of [
      ['--field-bg', '--background'],
      ['--field-border', '--input'],
      ['--field-ring', '--ring'],
      ['--field-error', '--destructive'],
      ['--field-radius', '--radius'],
    ]) {
      expect(rootBlock).toContain(`${l2}: var(${l1})`);
    }
  });
});
