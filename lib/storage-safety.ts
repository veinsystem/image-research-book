export class StorageCommitError extends Error {
  readonly cleanupPending: boolean;

  constructor(cleanupPending: boolean) {
    super("storage operation incomplete");
    this.cleanupPending = cleanupPending;
  }
}

export async function persistImageAtomically(options: {
  putObject: () => Promise<void>;
  insertMetadata: () => Promise<void>;
  removeObject: () => Promise<void>;
}) {
  await options.putObject();
  try {
    await options.insertMetadata();
  } catch {
    let cleanupPending = false;
    try {
      await options.removeObject();
    } catch {
      cleanupPending = true;
    }
    throw new StorageCommitError(cleanupPending);
  }
}

export async function deleteImageWithRecovery(options: {
  checkpointAndDeleteMetadata: () => Promise<void>;
  removeObject: () => Promise<void>;
  clearCheckpoint: () => Promise<void>;
}) {
  await options.checkpointAndDeleteMetadata();
  try {
    await options.removeObject();
    await options.clearCheckpoint();
    return { cleanupPending: false };
  } catch {
    return { cleanupPending: true };
  }
}
