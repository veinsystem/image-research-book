import { hashInviteToken, isInviteToken } from "./invite.ts";

export type RequestScope = {
  libraryId: string;
  inviteName: string;
  mode: "owner" | "invite";
};

type LibraryRecord = { libraryId: string; displayName: string } | null;

type ResolveScopeOptions = {
  requestUrl: string;
  ownerAuthorized: boolean;
  ownerLibraryId: string;
  sessionSecret?: string;
  findInviteByTokenHash: (tokenHash: string) => Promise<LibraryRecord>;
  findSessionByHash?: (sessionHash: string) => Promise<LibraryRecord>;
};

export async function resolveRequestScope({
  requestUrl,
  ownerAuthorized,
  ownerLibraryId,
  sessionSecret = "",
  findInviteByTokenHash,
  findSessionByHash = async () => null,
}: ResolveScopeOptions): Promise<RequestScope | null> {
  const inviteValue = new URL(requestUrl).searchParams.get("invite");
  if (inviteValue !== null) {
    const inviteToken = inviteValue.trim();
    if (!isInviteToken(inviteToken)) return null;
    const invitation = await findInviteByTokenHash(await hashInviteToken(inviteToken));
    return invitation
      ? { libraryId: invitation.libraryId, inviteName: invitation.displayName, mode: "invite" }
      : null;
  }

  if (ownerAuthorized) return { libraryId: ownerLibraryId, inviteName: "", mode: "owner" };
  if (sessionSecret && isInviteToken(sessionSecret)) {
    const session = await findSessionByHash(await hashInviteToken(sessionSecret));
    if (session) return { libraryId: session.libraryId, inviteName: session.displayName, mode: "invite" };
  }
  return null;
}
