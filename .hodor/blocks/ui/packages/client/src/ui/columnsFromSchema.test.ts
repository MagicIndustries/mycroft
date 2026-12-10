import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { columnsFromSchema } from './columnsFromSchema.js';

const PostLike = z.object({
  id: z.number(),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  body: z.string(),
  status: z.enum(['draft', 'published']),
  publishedAt: z.coerce.date().nullable(),
  category_id: z.number(),
  deletedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  auditUser_id: z.number().nullable(),
});

describe('columnsFromSchema', () => {
  it('picks id, the display field, short scalars, then audit — in that order', () => {
    const keys = columnsFromSchema(PostLike).map((c) => c.key);
    expect(keys[0]).toBe('id');
    expect(keys[1]).toBe('title'); // display heuristic: first of name/title/label/slug/email
    expect(keys.at(-2)).toBe('createdAt');
    expect(keys.at(-1)).toBe('updatedAt');
    expect(keys).toContain('status');
  });

  it('never surfaces long-text, refs, secrets, or handled-elsewhere fields', () => {
    const keys = columnsFromSchema(PostLike).map((c) => c.key);
    for (const hidden of ['body', 'excerpt', 'category_id', 'deletedAt', 'auditUser_id']) {
      expect(keys).not.toContain(hidden);
    }
    const withSecret = PostLike.extend({ passwordHash: z.string() });
    expect(columnsFromSchema(withSecret).map((c) => c.key)).not.toContain('passwordHash');
  });

  it('sortable flags follow the generated sort grammar only', () => {
    const sortable = columnsFromSchema(PostLike)
      .filter((c) => c.sortable)
      .map((c) => c.key);
    expect(sortable).toEqual(['id', 'title', 'createdAt', 'updatedAt']);
  });

  it('renders dates and booleans, and respects max', () => {
    const schema = z.object({
      id: z.number(),
      name: z.string(),
      active: z.boolean(),
      startsAt: z.coerce.date(),
      a: z.string(),
      b: z.string(),
      c: z.string(),
      d: z.string(),
      createdAt: z.coerce.date(),
      updatedAt: z.coerce.date(),
    });
    const columns = columnsFromSchema<Record<string, unknown>>(schema, { max: 5 });
    expect(columns.length).toBe(5); // id, name, one scalar, createdAt, updatedAt
    const active = columnsFromSchema<{ active: boolean }>(schema).find((c) => c.key === 'active');
    expect(active?.render?.({ active: true } as never)).toBe('✓');
    const created = columns.find((c) => c.key === 'createdAt');
    expect(typeof created?.render).toBe('function');
  });

  it('humanizes headers', () => {
    const schema = z.object({ id: z.number(), publishCount: z.number() });
    const col = columnsFromSchema(schema).find((c) => c.key === 'publishCount');
    expect(col?.header).toBe('Publish Count');
  });
});

describe('columnsFromSchema — nullable and dates', () => {
  it('renders a nullable boolean as a tick, like a non-nullable one', () => {
    const schema = z.object({ id: z.number(), name: z.string(), active: z.boolean().nullable() });
    const col = columnsFromSchema<{ active: boolean | null }>(schema).find(
      (c) => c.key === 'active',
    );
    expect(col?.render?.({ active: true } as never)).toBe('✓');
    expect(col?.render?.({ active: null } as never)).toBe('—');
  });

  // Dates used to be found by their name, so one not called `…At` was neither
  // date-rendered nor recognised at all. It now carries `format: 'date-time'`
  // from jsonShapeOf like any other date.
  it('date-renders a date whose name does not end in At', () => {
    const schema = z.object({ id: z.number(), name: z.string(), expiry: z.coerce.date() });
    const col = columnsFromSchema(schema).find((c) => c.key === 'expiry');
    expect(typeof col?.render).toBe('function');
    expect(col?.render?.({ expiry: null } as never)).toBe('—');
  });

  // Only createdAt/updatedAt are special (pulled out and appended last). The
  // filter that moved them used to drop EVERY date from the middle, which is
  // why a publishedAt never appeared in a list at all.
  it('gives a non-audit date a column, in declaration order', () => {
    const schema = z.object({
      id: z.number(),
      title: z.string(),
      publishedAt: z.coerce.date().nullable(),
      createdAt: z.coerce.date(),
      updatedAt: z.coerce.date(),
    });
    const keys = columnsFromSchema(schema).map((c) => c.key);
    expect(keys).toEqual(['id', 'title', 'publishedAt', 'createdAt', 'updatedAt']);
  });
});
