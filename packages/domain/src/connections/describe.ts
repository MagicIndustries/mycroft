// How a session is told about an outside service it may use. Pure.

export interface ConnectionFacts {
  name: string;
  service: string;
  kind: string;
  command: string | null;
  envVar: string | null;
  notes: string | null;
}

export interface SecretFacts {
  secret: string;
  service: string;
  level: string;
  environment: string;
  granted: boolean;
}

const LEVELS = ['read', 'write', 'admin'];

/** One connection, with the credentials Mycroft holds for it, lowest level first. */
export function describeConnection(connection: ConnectionFacts, secrets: readonly SecretFacts[]) {
  const held = secrets
    .filter((secret) => secret.service.toLowerCase() === connection.service.toLowerCase())
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  const lines = [`${connection.name}: ${connection.service}, reached by ${connection.kind}.`];
  if (connection.command) lines.push(`Command: ${connection.command}`);
  if (held.length === 0) {
    lines.push('Mycroft holds no credential for it that this project may use.');
  } else {
    lines.push(
      'Credentials, lowest level first (ask for the lowest that does the job):',
      ...held.map(
        (secret) =>
          `  - ${secret.secret} (${secret.level}, ${secret.environment})${secret.granted ? ', granted to you' : ', not granted: ask with request_access'}`,
      ),
    );
    if (connection.envVar)
      lines.push(
        `Use it with run_with_secret, env "${connection.envVar}"${connection.command ? `, and a command starting with ${connection.command}` : ''}. Never read a credential from a file.`,
      );
  }
  if (connection.notes) lines.push(connection.notes.trim());
  return lines.join('\n');
}
