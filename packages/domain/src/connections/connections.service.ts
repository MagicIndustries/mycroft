import { agentSessionService } from '../agentSession/agentSession.service.js';
import { connectionService } from '../connection/connection.service.js';
import { projectService } from '../project/project.service.js';
import { serviceService } from '../service/service.service.js';
import { secretAccessService } from '../secretAccess/secretAccess.service.js';
import { describeConnection } from './describe.js';

// The outside services a session may use, as Mycroft knows them.
//
// A connection says what a service is and how it is reached (a command, an
// environment variable). The credentials for it are the secrets recorded for
// the same service; a session still has to be granted one before it can use it.

export const connectionsService = {
  /** What a session can reach, in words. Null when nothing live answers to it. */
  async list(from: string): Promise<{ ok: boolean; text: string } | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const project = session.project_id
      ? await projectService.findById(session.project_id)
      : undefined;
    const organisation_id = project?.organisation_id ?? null;
    const connections = (await connectionService.findAll()).filter(
      (connection) =>
        (connection.project_id === null || connection.project_id === session.project_id) &&
        (connection.organisation_id === null || connection.organisation_id === organisation_id),
    );
    if (connections.length === 0)
      return { ok: true, text: 'Mycroft has no connections recorded for this project.' };
    const secrets = (await secretAccessService.list(from)) ?? [];
    const services = await serviceService.names();
    return {
      ok: true,
      text: connections
        .map((c) =>
          describeConnection(
            { ...c, service: services.get(c.service_id ?? 0) ?? 'unnamed' },
            secrets,
          ),
        )
        .join('\n\n'),
    };
  },
};
