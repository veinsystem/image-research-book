export type LocalImageView = {
  id: string;
  title: string;
  tags: string[];
  createdAt: string;
  src: string;
};

export type LocalBoardView = {
  id: string;
  name: string;
  imageIds: string[];
  createdAt: string;
};

export type LocalLibrary = {
  images: LocalImageView[];
  boards: LocalBoardView[];
};

type ImageRecord = Omit<LocalImageView, "src"> & { blob: Blob };

const DB_NAME = "research-book-device";
const DB_VERSION = 1;

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("local database request failed"));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("local database transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("local database transaction aborted"));
  });
}

function openDatabase() {
  if (typeof indexedDB === "undefined") throw new Error("local storage unavailable");
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("images")) database.createObjectStore("images", { keyPath: "id" });
      if (!database.objectStoreNames.contains("boards")) database.createObjectStore("boards", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("local database unavailable"));
  });
}

function titleFromFilename(filename: string) {
  return filename.replace(/\.[^/.]+$/, "").trim() || "untitled";
}

function inferTags(filename: string) {
  const source = filename.toLowerCase();
  const tags = new Set<string>();
  if (/screen|screenshot|capture/.test(source)) tags.add("screenshot");
  if (/type|font|logo|letter/.test(source)) tags.add("type");
  if (/room|space|interior/.test(source)) tags.add("space");
  if (/fabric|linen|wood|stone|material/.test(source)) tags.add("material");
  return tags.size ? [...tags].slice(0, 2) : ["untagged"];
}

export async function readLocalLibrary(): Promise<LocalLibrary> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(["images", "boards"], "readonly");
    const done = transactionDone(transaction);
    const [imageRecords, boards] = await Promise.all([
      requestResult<ImageRecord[]>(transaction.objectStore("images").getAll()),
      requestResult<LocalBoardView[]>(transaction.objectStore("boards").getAll()),
    ]);
    await done;
    const images = imageRecords
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map(({ blob, ...image }) => ({ ...image, src: URL.createObjectURL(blob) }));
    return {
      images,
      boards: boards.sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    };
  } finally {
    database.close();
  }
}

export async function saveLocalImage(file: File) {
  const image: ImageRecord = {
    id: crypto.randomUUID(),
    title: titleFromFilename(file.name),
    tags: inferTags(file.name),
    createdAt: new Date().toISOString(),
    blob: file,
  };
  const database = await openDatabase();
  try {
    const transaction = database.transaction("images", "readwrite");
    transaction.objectStore("images").put(image);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function deleteLocalImages(ids: string[]) {
  const imageIds = new Set(ids);
  const database = await openDatabase();
  try {
    const imageTransaction = database.transaction("images", "readwrite");
    const imageStore = imageTransaction.objectStore("images");
    ids.forEach((id) => imageStore.delete(id));
    await transactionDone(imageTransaction);

    const boardReadTransaction = database.transaction("boards", "readonly");
    const boardReadDone = transactionDone(boardReadTransaction);
    const boards = await requestResult<LocalBoardView[]>(boardReadTransaction.objectStore("boards").getAll());
    await boardReadDone;
    const boardTransaction = database.transaction("boards", "readwrite");
    const boardStore = boardTransaction.objectStore("boards");
    boards.forEach((board) => {
      const nextImageIds = board.imageIds.filter((id) => !imageIds.has(id));
      if (nextImageIds.length !== board.imageIds.length) boardStore.put({ ...board, imageIds: nextImageIds });
    });
    await transactionDone(boardTransaction);
  } finally {
    database.close();
  }
}

export async function saveLocalBoard(name: string, imageIds: string[]) {
  const board: LocalBoardView = {
    id: crypto.randomUUID(),
    name: name.trim().slice(0, 80) || "new board",
    imageIds: [...new Set(imageIds.filter(Boolean))],
    createdAt: new Date().toISOString(),
  };
  const database = await openDatabase();
  try {
    const transaction = database.transaction("boards", "readwrite");
    transaction.objectStore("boards").put(board);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}
