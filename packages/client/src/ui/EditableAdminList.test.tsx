// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { EditableAdminList } from './EditableAdminList.js';
import { useToastStore } from './Toasts.js';

// Inline edits don't go through useHodorForm, so this composite reports its
// own save outcome. Without it, the one list where you edit in place would
// be the one place a save says nothing.

interface Row {
  id: number;
  name: string;
}

const columns = [{ key: 'name' as const, header: 'Name', input: 'text' as const }];
const rows: Row[] = [{ id: 1, name: 'Engineering' }];

const messages = () => useToastStore.getState().toasts.map((t) => `${t.type}:${t.message}`);

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
  // No <Toasts /> is mounted in these tests, which trips the "nobody will
  // see this" development warning by design.
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const startEditing = () =>
  act(() => {
    screen.getByRole('button', { name: 'Edit' }).click();
  });

const clickSave = async () => {
  await act(async () => {
    screen.getByRole('button', { name: 'Save' }).click();
  });
};

describe('EditableAdminList — save feedback', () => {
  it('toasts success naming the entity', async () => {
    render(
      <EditableAdminList<Row>
        columns={columns}
        rows={rows}
        entity="Category"
        onSave={() => Promise.resolve()}
      />,
    );
    startEditing();
    await clickSave();
    expect(messages()).toEqual(['success:Category saved']);
  });

  it('falls back to a generic message with no entity', async () => {
    render(
      <EditableAdminList<Row> columns={columns} rows={rows} onSave={() => Promise.resolve()} />,
    );
    startEditing();
    await clickSave();
    expect(messages()).toEqual(['success:Saved']);
  });

  it('toasts the server message when the save rejects', async () => {
    render(
      <EditableAdminList<Row>
        columns={columns}
        rows={rows}
        entity="Category"
        onSave={() => Promise.reject({ body: { error: { message: 'Name already taken' } } })}
      />,
    );
    startEditing();
    await clickSave();
    expect(messages()).toEqual(['error:Name already taken']);
  });

  it('keeps the row in edit mode on failure so the draft survives', async () => {
    render(
      <EditableAdminList<Row>
        columns={columns}
        rows={rows}
        onSave={() => Promise.reject(new Error('boom'))}
      />,
    );
    startEditing();
    await clickSave();
    // Still editing: Save is on screen, Edit is not.
    expect(screen.queryByRole('button', { name: 'Save' })).toBeTruthy();
    expect(messages()).toEqual(["error:Couldn't save"]);
  });

  it('leaves edit mode on success', async () => {
    render(
      <EditableAdminList<Row> columns={columns} rows={rows} onSave={() => Promise.resolve()} />,
    );
    startEditing();
    await clickSave();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeTruthy();
  });

  it('says nothing when toasts are turned off', async () => {
    render(
      <EditableAdminList<Row>
        columns={columns}
        rows={rows}
        toast={false}
        onSave={() => Promise.resolve()}
      />,
    );
    startEditing();
    await clickSave();
    expect(messages()).toEqual([]);
  });
});
