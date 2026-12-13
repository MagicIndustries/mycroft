import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { DeployTargetCreateSchema } from '@app/shared/deployTarget/deployTarget.schemas.js';
import { EnvironmentCreateSchema } from '@app/shared/environment/environment.schemas.js';
import { InstructionPartCreateSchema } from '@app/shared/instructionPart/instructionPart.schemas.js';
import { OrganisationCreateSchema } from '@app/shared/organisation/organisation.schemas.js';
import { ProjectCreateSchema } from '@app/shared/project/project.schemas.js';
import { ServiceCreateSchema } from '@app/shared/service/service.schemas.js';
import type { FieldChromeContract } from '../form/Field.js';
import type { FieldBinding } from '../form/useHodorForm.js';
import { tsr } from '../tsr.js';
import { DialogFrame } from '../ui/Dialog.js';
import { fieldsFromSchema } from '../ui/fields.js';
import { SchemaForm } from '../ui/SchemaForm.js';
import { serverMessage, useNotification } from '../ui/Toasts.js';
import { RECORD_HELP } from './help.js';
import { RecordPickerField } from './RecordPickerField.js';

// The records other records point at, each as a pick-or-add field.
//
// Adding a record that needs nothing but a name happens in place. One that
// needs more (an environment has a place in the ladder) opens its own create
// form in a dialog, with the typed name filled in.

interface Kind {
  /** What one is called: "organisation". */
  noun: string;
  /** The query key its lists are held under, so a new one shows up everywhere. */
  key: string;
  schema: z.ZodType;
  api: any;
  sortBy: string;
  /** Which of the records may be picked; all of them when absent. */
  only?: (row: Record<string, unknown>) => boolean;
  /** What a new one starts with, beside its name. */
  starts?: Record<string, unknown>;
}

export const RECORD_KINDS = {
  organisation: {
    noun: 'organisation',
    key: 'organisations',
    schema: OrganisationCreateSchema,
    api: tsr.organisations,
    sortBy: 'name',
  },
  service: {
    noun: 'service',
    key: 'services',
    schema: ServiceCreateSchema,
    api: tsr.services,
    sortBy: 'name',
  },
  environment: {
    noun: 'environment',
    key: 'environments',
    schema: EnvironmentCreateSchema,
    api: tsr.environments,
    sortBy: 'id',
  },
  project: {
    noun: 'project',
    key: 'projects',
    schema: ProjectCreateSchema,
    api: tsr.projects,
    sortBy: 'name',
  },
  playbook: {
    noun: 'playbook',
    key: 'instructionParts',
    schema: InstructionPartCreateSchema,
    api: tsr.instructionParts,
    sortBy: 'name',
    only: (row) => row['kind'] === 'playbook' && !row['retiredAt'],
    starts: { kind: 'playbook', layer: 'project' },
  },
  deployTarget: {
    noun: 'deploy target',
    key: 'deployTargets',
    schema: DeployTargetCreateSchema,
    api: tsr.deployTargets,
    sortBy: 'name',
  },
} satisfies Record<string, Kind>;
export type RecordKind = keyof typeof RECORD_KINDS;

// The most one list request may ask for (the query schema's own ceiling). A
// set of records larger than this needs a picker that searches on the server.
const ALL = { page: 1, pageSize: 200, sortDir: 'asc' } as const;

/** Every record of a kind, as the list request returns them. */
export function useRecords(kind: RecordKind): { id: number; name: string }[] | undefined {
  const spec: Kind = RECORD_KINDS[kind];
  const list = spec.api.list.useQuery({
    queryKey: [spec.key, 'all'],
    queryData: { query: { ...ALL, sortBy: spec.sortBy } },
  });
  if (list.data?.status !== 200) return undefined;
  const rows = list.data.body.items as { id: number; name: string }[];
  return spec.only ? rows.filter((row) => spec.only?.(row as Record<string, unknown>)) : rows;
}

/** A lookup from id to name, for lists that show what a row points at. */
export function useRecordNames(kind: RecordKind): (id: number | null | undefined) => string {
  const records = useRecords(kind);
  return useCallback(
    (id) => (id ? (records?.find((record) => record.id === id)?.name ?? '') : ''),
    [records],
  );
}

export interface RecordPickerProps extends FieldChromeContract {
  kind: RecordKind;
  value: number | null;
  onChange: (value: number | null) => void;
}

export function RecordPicker({ kind, value, onChange, ...chrome }: RecordPickerProps) {
  const spec: Kind = RECORD_KINDS[kind];
  const queryClient = useQueryClient();
  const { addNotification } = useNotification();
  const records = useRecords(kind);
  const [draft, setDraft] = useState<string | null>(null);

  const fields = fieldsFromSchema(spec.schema);
  const needsForm = fields.some((field) => field.required && field.name !== 'name');
  const create = spec.api.create.useMutation({
    onSuccess: (saved: { body: { id: number } }) => {
      void queryClient.invalidateQueries({ queryKey: [spec.key] });
      setDraft(null);
      onChange(saved.body.id);
    },
    onError: (error: unknown) => {
      if (!needsForm)
        addNotification({
          message: serverMessage(error, `Could not add the ${spec.noun}`),
          type: 'error',
        });
    },
  });

  const add = (name: string) => {
    if (needsForm) return setDraft(name);
    // Everything but the name is optional: send the name and leave the rest empty.
    const blank = Object.fromEntries(
      fields.filter((field) => field.nullable).map((field) => [field.name, null]),
    );
    create.mutate({ body: { ...blank, name } });
  };

  return (
    <>
      <RecordPickerField
        {...chrome}
        noun={spec.noun}
        value={value}
        onChange={onChange}
        options={records?.map((record) => ({ id: record.id, label: record.name }))}
        onAdd={add}
        disabled={chrome.disabled || create.isPending}
      />
      <DialogFrame open={draft !== null} onClose={() => setDraft(null)} title={`New ${spec.noun}`}>
        {/* A submit inside the dialog must not reach the form this field sits
            in: React events travel up through a portal to the parent form. */}
        <div onSubmit={(event) => event.stopPropagation()}>
          {draft !== null ? (
            <SchemaForm
              schema={spec.schema}
              entity={spec.noun}
              toast={false}
              submitLabel={`Add ${spec.noun}`}
              submitting={create.isPending}
              error={create.isError}
              serverError={create.error}
              help={RECORD_HELP[kind] ?? {}}
              defaultValues={{ ...spec.starts, name: draft }}
              onSubmit={(body) => create.mutate({ body })}
            />
          ) : null}
        </div>
      </DialogFrame>
    </>
  );
}

const KIND_OF: Record<string, RecordKind> = {
  organisation_id: 'organisation',
  service_id: 'service',
  environment_id: 'environment',
  project_id: 'project',
  toProject_id: 'project',
  fromProject_id: 'project',
  playbook_id: 'playbook',
  target_id: 'deployTarget',
};
const LABEL: Record<RecordKind, string> = {
  organisation: 'Organisation',
  service: 'Service',
  environment: 'Environment',
  project: 'Project',
  playbook: 'Playbook',
  deployTarget: 'Deploy target',
};

/**
 * SchemaForm `overrides` that turn a form's record fields into pickers: pass
 * the field names the form has, and the help text the form already holds.
 */
export function recordFields(
  names: string[],
  help: Record<string, string> = {},
  required: string[] = [],
) {
  return Object.fromEntries(
    names.map((name) => {
      const kind = KIND_OF[name];
      if (!kind) throw new Error(`No record kind is known for the field ${name}`);
      return [
        name,
        (binding: FieldBinding<any>) => (
          <RecordPicker
            kind={kind}
            label={LABEL[kind]}
            {...(help[name] ? { help: help[name] } : {})}
            required={required.includes(name)}
            value={typeof binding.value === 'number' ? binding.value : null}
            onChange={binding.onChange}
            error={binding.error}
          />
        ),
      ];
    }),
  );
}

const PLURAL: Record<RecordKind, string> = {
  organisation: 'organisations',
  service: 'services',
  environment: 'environments',
  project: 'projects',
  playbook: 'instructionParts',
  deployTarget: 'deployTargets',
};

/** Whether a field points at one of these records, and so should show its name. */
export const isRecordField = (name: string): boolean => name in KIND_OF;

/** The heading for such a field: "Organisation", not "Organisation id". */
export const recordFieldLabel = (name: string): string => {
  const kind = KIND_OF[name];
  return kind ? LABEL[kind] : name;
};

/** The record a field points at, by name, linked to its own screen. */
export function RecordName({ field, id }: { field: string; id: number }) {
  const kind = KIND_OF[field] ?? 'project';
  const nameOf = useRecordNames(kind);
  return <Link to={`/${PLURAL[kind]}/${id}`}>{nameOf(id) || `#${id}`}</Link>;
}
