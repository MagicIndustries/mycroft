import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import {
  SESSION_MODEL_AUTO,
  SESSION_MODEL_DEFAULT,
  SESSION_PERMISSIONS,
  type SessionPermissions,
} from '@app/shared/agentSession/agentSession.constants.js';
import type { ModelOption } from '@app/shared/modelOption/modelOption.schemas.js';
import type { Project } from '@app/shared/project/project.schemas.js';
import type { ProjectFolder } from '@app/shared/projectFolder/projectFolder.schemas.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { useRecordNames } from '../../records/RecordPicker.js';
import { tsr } from '../../tsr.js';
import { agentSessionApi } from './agentSession.api.js';

// Start a session from the control surface: pick a project, say what to do,
// and either pick a model or leave it to Mycroft's router. The session shows up on the board by itself once Claude Code
// has started it.

interface Draft {
  workIn: string;
  title?: string;
  task?: string;
  model: string;
  permissions: SessionPermissions;
  body: string;
}

interface Place {
  label: string;
  project: Project;
  folder?: ProjectFolder;
}

const HELP = {
  workIn:
    'The project, and which of its folders to work in. A project with no folders gets a workspace of its own.',
  title:
    'Its name on the bus. It never changes. Leave empty to have one made from the project name.',
  task: 'A short label for what this session is for. Shown on its card.',
  model:
    "'auto' has Mycroft choose from the model catalogue; 'default' uses Claude Code's own setting.",
  permissions:
    "'inherit' leaves permissions to Claude Code's own setting on that machine. 'ask' has the session ask before anything not already allowed, and each ask comes to the Needs-you queue to allow or deny. Local models have no permissions to ask for.",
  body: 'The first thing to ask it.',
};

export function SessionStart() {
  const navigate = useNavigate();
  const { addNotification } = useNotification();
  // The framework's list ceiling; a control surface with more projects than
  // that needs a search box here, not a bigger number.
  const projects = tsr.projects.list.useQuery({
    queryKey: ['projects', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });
  const rows = useMemo(
    () => (projects.data?.status === 200 ? (projects.data.body.items as Project[]) : []),
    [projects.data],
  );

  const catalogue = tsr.modelOptions.list.useQuery({
    queryKey: ['modelOptions', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });
  const models = useMemo(
    () =>
      catalogue.data?.status === 200
        ? (catalogue.data.body.items as ModelOption[]).filter((m) => m.enabled).map((m) => m.name)
        : [],
    [catalogue.data],
  );

  const folderList = tsr.projectFolders.list.useQuery({
    queryKey: ['projectFolders', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });
  // One choice per place a session can work: each folder of each project, and
  // each project that has no folder.
  const organisationName = useRecordNames('organisation');
  const places = useMemo((): Place[] => {
    const folders =
      folderList.data?.status === 200 ? (folderList.data.body.items as ProjectFolder[]) : [];
    return rows.flatMap((project) => {
      // Whose work it is goes first, so company and personal projects read apart.
      const organisation = organisationName(project.organisation_id);
      const name = organisation ? `${organisation} / ${project.name}` : project.name;
      const own = folders.filter((f) => f.project_id === project.id);
      if (own.length === 0) return [{ label: `${name} · no folder`, project }];
      return own.map((folder) => ({
        label: `${name} · ${folder.label ?? folder.path}`,
        project,
        folder,
      }));
    });
  }, [rows, folderList.data, organisationName]);

  const start = agentSessionApi.start.useMutation({
    onSuccess: (result) => {
      const { title, model, reason } = result.body;
      addNotification({
        message: reason
          ? `Started ${title} on ${model}: ${reason}`
          : `Started ${title} on ${model}`,
        type: 'success',
      });
      void navigate('/sessions');
    },
    onError: (error) => {
      addNotification({
        message: serverMessage(error, "Couldn't start the session"),
        type: 'error',
      });
    },
  });

  // The project is chosen by name, so the form's schema is built from the
  // projects that exist; the contract still takes its id.
  const schema = useMemo(() => {
    const names = places.map((p) => p.label);
    if (names.length === 0) return null;
    return z.object({
      workIn: z.enum(names as [string, ...string[]]),
      title: z.string().max(80).optional(),
      task: z.string().max(200).optional(),
      model: z.enum([SESSION_MODEL_AUTO, SESSION_MODEL_DEFAULT, ...models]),
      permissions: z.enum(SESSION_PERMISSIONS),
      body: z.string().min(1),
    });
  }, [places, models]);

  if (projects.isPending || folderList.isPending) return <p>Loading…</p>;

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Start a session</h1>
      {schema === null ? (
        <p className="text-sm text-muted-foreground">
          There are no projects yet.{' '}
          <Link className="underline" to="/projects/new">
            Add a project
          </Link>{' '}
          first.
        </p>
      ) : (
        <SchemaForm<Draft>
          schema={schema}
          submitLabel="Start session"
          submitting={start.isPending}
          toast={false}
          help={HELP}
          defaultValues={{
            model: SESSION_MODEL_AUTO,
            permissions: 'inherit',
            ...(places[0] ? { workIn: places[0].label } : {}),
          }}
          onSubmit={(draft) => {
            const place = places.find((p) => p.label === draft.workIn);
            if (!place) return;
            start.mutate({
              body: {
                project_id: place.project.id,
                ...(place.folder ? { folder_id: place.folder.id } : {}),
                ...(draft.task ? { task: draft.task } : {}),
                model: draft.model,
                permissions: draft.permissions,
                body: draft.body,
                ...(draft.title ? { title: draft.title } : {}),
              },
            });
          }}
        />
      )}
    </section>
  );
}
