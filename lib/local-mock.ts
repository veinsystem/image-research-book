import { hashInviteToken } from "./invite.ts";
import { canManageLibrary } from "./permissions.ts";
import type { RequestScope } from "./request-scope.ts";

export type FixtureImage = { id: string; title: string; tags: string[] };
export type FixtureBoard = { id: string; name: string; imageIds: string[] };
export type FixtureLibrary = { id: string; images: FixtureImage[]; boards: FixtureBoard[] };

type Invite = {
  tokenHash: string;
  libraryId: string;
  ownerLibraryId: string;
  displayName: string;
  expiresAt: number;
  firstUsedAt: number | null;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

export class LocalResearchBookMock {
  private readonly libraries = new Map<string, FixtureLibrary>();
  private readonly invites = new Map<string, Invite>();

  constructor(fixtures: FixtureLibrary[]) {
    for (const fixture of fixtures) this.libraries.set(fixture.id, structuredClone(fixture));
  }

  owner(libraryId = "legacy"): RequestScope {
    return { libraryId, inviteName: "", mode: "owner" };
  }

  async issueInvite(owner: RequestScope, options: {
    token: string;
    libraryId: string;
    displayName: string;
    now: number;
    ttlMs: number;
  }) {
    if (!canManageLibrary(owner)) throw new Error("not allowed");
    const tokenHash = await hashInviteToken(options.token);
    this.libraries.set(options.libraryId, { id: options.libraryId, images: [], boards: [] });
    this.invites.set(tokenHash, {
      tokenHash,
      libraryId: options.libraryId,
      ownerLibraryId: owner.libraryId,
      displayName: options.displayName,
      expiresAt: options.now + options.ttlMs,
      firstUsedAt: null,
      lastUsedAt: null,
      revokedAt: null,
    });
    return { token: options.token, tokenHash };
  }

  async useInvite(token: string, now: number): Promise<RequestScope | null> {
    const invitation = this.invites.get(await hashInviteToken(token));
    if (!invitation || invitation.revokedAt !== null || invitation.expiresAt <= now) return null;
    invitation.firstUsedAt ??= now;
    invitation.lastUsedAt = now;
    return { libraryId: invitation.libraryId, inviteName: invitation.displayName, mode: "invite" };
  }

  list(scope: RequestScope, query = "") {
    const library = this.requireLibrary(scope.libraryId);
    const normalized = query.trim().toLocaleLowerCase();
    return structuredClone({
      images: normalized
        ? library.images.filter((image) => `${image.title}\n${image.tags.join(" ")}`.toLocaleLowerCase().includes(normalized))
        : library.images,
      boards: library.boards,
    });
  }

  upload(scope: RequestScope, payload: FixtureImage & { libraryId?: string }) {
    const library = this.requireLibrary(scope.libraryId);
    const image = { id: payload.id, title: payload.title, tags: payload.tags };
    if (library.images.some((candidate) => candidate.id === image.id)) throw new Error("duplicate");
    library.images.push(structuredClone(image));
    return image.id;
  }

  updateTags(scope: RequestScope, imageId: string, tags: string[]) {
    const image = this.requireLibrary(scope.libraryId).images.find((candidate) => candidate.id === imageId);
    if (!image) throw new Error("not found");
    image.tags = [...new Set(tags)];
  }

  createBoard(scope: RequestScope, board: FixtureBoard & { libraryId?: string }) {
    const library = this.requireLibrary(scope.libraryId);
    if (!board.imageIds.every((id) => library.images.some((image) => image.id === id))) throw new Error("not found");
    const safeBoard = { id: board.id, name: board.name, imageIds: board.imageIds };
    library.boards.push(structuredClone(safeBoard));
  }

  deleteImage(scope: RequestScope, imageId: string) {
    if (!canManageLibrary(scope)) throw new Error("not allowed");
    const library = this.requireLibrary(scope.libraryId);
    const index = library.images.findIndex((image) => image.id === imageId);
    if (index < 0) throw new Error("not found");
    library.images.splice(index, 1);
  }

  async revokeInvite(owner: RequestScope, tokenHash: string, now: number) {
    if (!canManageLibrary(owner)) throw new Error("not allowed");
    const invitation = this.invites.get(tokenHash);
    if (!invitation || invitation.ownerLibraryId !== owner.libraryId) throw new Error("not found");
    invitation.revokedAt = now;
  }

  databaseSnapshot() {
    return JSON.stringify({ libraries: [...this.libraries.values()], invites: [...this.invites.values()] });
  }

  private requireLibrary(libraryId: string) {
    const library = this.libraries.get(libraryId);
    if (!library) throw new Error("not found");
    return library;
  }
}
