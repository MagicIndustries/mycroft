// Owned forever — hodor never touches this file.
//
// One person, by id, for showing who touched a record (hodor
// .scratch/record-view/05). One query per distinct id: react-query keys it by
// id, so a list of rows all updated by the same person asks once, and every
// chip on the screen shares the answer. `users.card` answers any signed-in
// user — no user:read — with just the id and email.
import { tsr } from '../../tsr.js';

export interface UserCardData {
  id: number;
  email: string;
}

/** The card, or null while loading, for an unknown id, or with no id at all. */
export function useUserCard(userId: number | null | undefined): UserCardData | null {
  const query = tsr.users.card.useQuery({
    queryKey: ['users', 'card', userId],
    queryData: { params: { id: userId ?? 0 } },
    enabled: userId != null,
    // A 404 is an answer (the person was deleted), not a blip to retry.
    retry: false,
    staleTime: 5 * 60_000,
  });
  return query.data?.status === 200 ? query.data.body : null;
}
