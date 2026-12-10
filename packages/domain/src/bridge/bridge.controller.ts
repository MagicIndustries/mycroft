import type {
  BridgeHookBody,
  BridgeReport,
  BridgeSend,
} from '@app/shared/bridge/bridge.schemas.js';
import { bridgeService as service } from './bridge.service.js';

export const bridgeController = {
  hook: (event: string, body: BridgeHookBody) => service.hook(event, body),
  send: (input: BridgeSend) => service.send(input),
  report: (input: BridgeReport) => service.report(input),
  hello: (sessionId: string) => service.hello(sessionId),
  sessions: () => service.sessions(),
};
