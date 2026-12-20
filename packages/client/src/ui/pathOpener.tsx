import { createContext, useContext } from 'react';

// What happens when a file path in rendered text is clicked with the command
// key held: the screen it is on says (a thread's console opens it on the
// machine). Where nobody says, nothing happens.
export type PathOpener = (path: string, how: { reveal: boolean }) => void;

const Context = createContext<PathOpener | null>(null);

export const PathOpenerProvider = Context.Provider;
export const usePathOpener = (): PathOpener | null => useContext(Context);
