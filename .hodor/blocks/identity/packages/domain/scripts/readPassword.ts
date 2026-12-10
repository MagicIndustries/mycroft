// How the credential scripts get a password without it landing in shell
// history or a process listing (hodor #6). In order:
//   1. ADMIN_PASSWORD, for CI and scripted setups;
//   2. stdin, when something is piped in (`hodor auth reset-password` does
//      this);
//   3. a masked prompt on a terminal, typed twice.
// A password passed as an argument still works, with a warning, so an old
// command in someone's notes keeps working.

export async function readPassword(argv: string | undefined): Promise<string> {
  if (argv !== undefined) {
    console.error(
      'warning: a password given as an argument lands in shell history and process listings — ' +
        'leave it off and you will be prompted, or pipe it in, or set ADMIN_PASSWORD',
    );
    return argv;
  }
  const fromEnv = process.env['ADMIN_PASSWORD'];
  if (fromEnv) return fromEnv;
  if (!process.stdin.isTTY) {
    const piped = await readStdin();
    if (piped === '') fail('no password on stdin');
    return piped;
  }
  const first = await askHidden('Password: ');
  if (first === '') fail('empty password');
  if ((await askHidden('Again: ')) !== first) fail('the two passwords did not match');
  return first;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  // One trailing newline is the pipe's, not the password's.
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}

/** Reads a line from the terminal without echoing it. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (input: string) => {
      for (const char of input) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          // Ctrl-C: raw mode swallows the signal, so honour it here.
          stdin.setRawMode(false);
          process.stdout.write('\n');
          process.exit(130);
        }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on('data', onData);
  });
}
