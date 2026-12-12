import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import type { Project } from '@app/shared/project/project.schemas.js';
import { SchemaForm } from '../../ui/SchemaForm.js';
import { serverMessage, useNotification } from '../../ui/Toasts.js';
import { useRecordNames } from '../../records/RecordPicker.js';
import { tsr } from '../../tsr.js';
import { agentSessionApi } from '../agentSession/agentSession.api.js';

// The operator asks a project for work. Mycroft starts a session in that
// project to do it; the result comes back to this list and as an alert.

interface Draft {
  project: string;
  title: string;
  body: string;
}

const HELP = {
  project: 'The project whose session should do the work.',
  title: 'One line saying what is wanted.',
  body: 'The full request: what, why, and what you need back (a version, a tag, a commit).',
};

export function WorkRequestAsk() {
  const navigate = useNavigate();
  const { addNotification } = useNotification();
  const projects = tsr.projects.list.useQuery({
    queryKey: ['projects', 'all'],
    queryData: { query: { page: 1, pageSize: 200, sortBy: 'id', sortDir: 'asc' } },
  });
  const organisationName = useRecordNames('organisation');
  const label = useCallback(
    (project: Project) => {
      const organisation = organisationName(project.organisation_id);
      return organisation ? `${organisation} / ${project.name}` : project.name;
    },
    [organisationName],
  );
  const rows = useMemo(
    () => (projects.data?.status === 200 ? (projects.data.body.items as Project[]) : []),
    [projects.data],
  );
  const ask = agentSessionApi.askWork.useMutation({
    onSuccess: (result) => {
      addNotification({
        message: `Request #${result.body.id} is with a session of that project`,
        type: 'success',
      });
      void navigate('/workRequests');
    },
    onError: (error) => {
      addNotification({
        message: serverMessage(error, "Couldn't send the request"),
        type: 'error',
      });
    },
  });

  // The project is chosen by name, so the schema is built from the projects that exist.
  const schema = useMemo(() => {
    const names = rows.map(label);
    if (names.length === 0) return null;
    return z.object({
      project: z.enum(names as [string, ...string[]]),
      title: z.string().min(1).max(200),
      body: z.string().min(1),
    });
  }, [rows, label]);

  if (projects.isPending) return <p>Loading…</p>;
  if (schema === null) return <p>There are no projects yet.</p>;

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Ask a project for work</h1>
        <p className="text-sm text-muted-foreground">
          Mycroft starts a session in the project to do it. The result is shown in the list of work
          requests.
        </p>
      </header>
      <SchemaForm<Draft>
        schema={schema}
        submitLabel="Send request"
        submitting={ask.isPending}
        toast={false}
        help={HELP}
        onSubmit={(draft) => {
          const project = rows.find((row) => label(row) === draft.project);
          if (!project) return;
          ask.mutate({ body: { project_id: project.id, title: draft.title, body: draft.body } });
        }}
      />
    </section>
  );
}
