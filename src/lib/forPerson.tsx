import { Fragment, type ReactNode } from 'react';
import { useAuth } from './nostr';

/**
 * Children start new whenever the signed-in person changes: a sign-out, a
 * sign-in, or another person signing in (also from another Cloistr app, which
 * @cloistr/ui 0.58 applies to open pages). Anything inside that holds one
 * person's state (a failed Add with its Retry, a Remove in progress, a
 * recommendation being made) is dropped rather than shown to, or acted on
 * for, the next person.
 */
export function ForPerson({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  return <Fragment key={state.pubkey ?? 'signed-out'}>{children}</Fragment>;
}
