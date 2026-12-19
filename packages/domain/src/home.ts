import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * The folder on this machine where Mycroft keeps its own things: thread
 * folders, clones, rules, the secrets key, and the address its sessions report
 * to (node.env). It is ~/.mycroft unless MYCROFT_HOME says otherwise, which is
 * how a second instance (one for trials, say) runs beside the first without
 * the two reading each other's files.
 */
export const mycroftHome = (): string => process.env['MYCROFT_HOME'] || join(homedir(), '.mycroft');
