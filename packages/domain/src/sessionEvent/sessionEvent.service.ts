import { sessionEventRepository as repo } from './sessionEvent.repository.js';
import { sessionEventServiceBase as base } from './sessionEvent.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const sessionEventService = {
  ...base,
  // -- custom domain methods below --
  findOfTypeForSession: (sessionId: number, type: string) =>
    repo.findOfTypeForSession(sessionId, type),
  findOfTypesForSessions: (sessionIds: number[], types: string[]) =>
    repo.findOfTypesForSessions(sessionIds, types),
  findNoteWrites: (sessionIds: number[]) => repo.findNoteWrites(sessionIds),
  findSubAgentEvents: (sessionIds: number[]) => repo.findSubAgentEvents(sessionIds),
  findLatestCommands: (sessionIds: number[]) => repo.findLatestCommands(sessionIds),
  findRecentCommands: (sessionIds: number[], each: number) =>
    repo.findRecentCommands(sessionIds, each),
  countCommands: (sessionIds: number[]) => repo.countCommands(sessionIds),
  findCommands: (sessionId: number, agent: string, limit: number) =>
    repo.findCommands(sessionId, agent, limit),
  findLatestForSession: (sessionId: number, limit: number) =>
    repo.findLatestForSession(sessionId, limit),
};
