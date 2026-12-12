// The words Mycroft uses with the session that does a work request. Pure.

/** The bus name of the session started for a request; it is how the session is known to be the one. */
export const workerTitle = (project: string, id: number) =>
  `${project.replace(/[^A-Za-z0-9._-]/g, '-')}-request-${id}`;

/** What the session started for a request is first told. */
export function openingPrompt(
  request: { id: number; title: string; body: string },
  asker: string | null,
): string {
  return [
    `This is work request #${request.id}, asked of this project by ${asker ? `the session "${asker}" working in another project` : 'the operator'}. Mycroft started you to do it.`,
    `What is wanted: ${request.title}`,
    request.body,
    `Do the work in this project by this project's own rules (branch, tests, review, release as they apply). When it is finished, call the mycroft finish_work tool with id ${request.id} and a result the asker can act on: what changed, and the version, tag, branch or commit they should take. If you cannot or should not do it, call finish_work with failed set to true and say why. Do not leave a ticket in another repo; the result goes back through that tool.`,
  ].join('\n\n');
}
