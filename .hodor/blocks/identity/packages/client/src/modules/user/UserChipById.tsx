// Owned forever — hodor never touches this file.
//
// The ui block's UserChip, filled from identity: what generated record views
// pass to AuditStrip's `renderUser` when this file exists (the CLI looks for
// it). A component rather than a function because it calls a hook, which
// `renderUser` itself — a plain callback — cannot.
//
// Identity has no name column, so the email is the label. Until the card
// arrives, or for a user that no longer exists, the chip is "User #id".
import { UserChip } from '../../ui/UserCard.js';
import { useCan } from '../auth/Guarded.js';
import { userCapabilities } from '@app/shared/user/user.capabilities.js';
import { useUserCard } from './user.hooks.js';

export function UserChipById({ userId }: { userId: number }) {
  const card = useUserCard(userId);
  // The card offers "Open" only to someone who may open the user screen.
  const canOpen = useCan(userCapabilities.read);
  return (
    <UserChip
      person={card ? { name: card.email } : null}
      fallback={`User #${userId}`}
      href={canOpen ? `/users/${userId}` : undefined}
    />
  );
}
