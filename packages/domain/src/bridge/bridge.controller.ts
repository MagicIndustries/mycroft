import type {
  BridgeHookBody,
  BridgeNote,
  BridgeReport,
  BridgeSend,
} from '@app/shared/bridge/bridge.schemas.js';
import { bridgeService as service } from './bridge.service.js';

export const bridgeController = {
  hook: (event: string, body: BridgeHookBody, gone?: Promise<void>) =>
    service.hook(event, body, gone),
  send: (input: BridgeSend) => service.send(input),
  report: (input: BridgeReport) => service.report(input),
  note: (input: BridgeNote) => service.note(input),
  hello: (sessionId: string) => service.hello(sessionId),
  sessions: () => service.sessions(),
};
