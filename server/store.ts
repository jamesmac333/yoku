import fs from "fs";
import path from "path";
import { config } from "./config.ts";

// A small document store with one interface and three backends:
// Firestore on the live site, a JSON file for local development, and memory for tests.
// Every path the API uses starts with users/{verified user id}, so one person can never reach another's data.

export type Op = "==" | ">=" | "<=" | ">" | "<";

export interface Store {
  get<T>(docPath: string): Promise<T | null>;
  set<T extends object>(docPath: string, data: T): Promise<void>;
  remove(docPath: string): Promise<void>;
  list<T>(collectionPath: string): Promise<T[]>;
  /** Documents in a collection where one field compares to a value */
  query<T>(collectionPath: string, field: string, op: Op, value: string | number | boolean): Promise<T[]>;
  /** Read, change and write one document atomically. Return the new data, or null to delete it. */
  update<T extends object>(docPath: string, change: (current: T | null) => T | null): Promise<T | null>;
}

function compare(a: unknown, op: Op, b: unknown): boolean {
  const x = a as string | number, y = b as string | number;
  switch (op) {
    case "==": return a === b;
    case ">=": return x >= y;
    case "<=": return x <= y;
    case ">": return x > y;
    case "<": return x < y;
  }
}

/** Shared logic for the file and memory stores, which hold every document in one map */
abstract class MapStore implements Store {
  protected abstract data: Map<string, unknown>;
  protected persist(): void {}
  // Serialise updates so concurrent requests can't interleave read-modify-write
  private queue: Promise<unknown> = Promise.resolve();

  async get<T>(p: string) {
    const v = this.data.get(p);
    return v === undefined ? null : (structuredClone(v) as T);
  }
  async set<T extends object>(p: string, d: T) {
    this.data.set(p, structuredClone(d));
    this.persist();
  }
  async remove(p: string) {
    this.data.delete(p);
    this.persist();
  }
  async list<T>(c: string) {
    const prefix = c + "/";
    return [...this.data.entries()]
      .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/"))
      .map(([, v]) => structuredClone(v) as T);
  }
  async query<T>(c: string, field: string, op: Op, value: string | number | boolean) {
    return (await this.list<Record<string, unknown>>(c)).filter((d) => compare(d[field], op, value)) as T[];
  }
  update<T extends object>(p: string, change: (current: T | null) => T | null): Promise<T | null> {
    const run = this.queue.then(async () => {
      const next = change(await this.get<T>(p));
      if (next === null) await this.remove(p);
      else await this.set(p, next);
      return next;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

class FileStore extends MapStore {
  private file = path.resolve(process.env.DEV_DATA_FILE || "dev-data.json");
  protected data = new Map<string, unknown>(
    fs.existsSync(this.file) ? Object.entries(JSON.parse(fs.readFileSync(this.file, "utf8"))) : [],
  );
  protected persist() {
    fs.writeFileSync(this.file, JSON.stringify(Object.fromEntries(this.data), null, 2));
  }
}

/** In-memory store for tests */
export class MemoryStore extends MapStore {
  data = new Map<string, unknown>();
}

class FirestoreStore implements Store {
  private db: import("@google-cloud/firestore").Firestore;
  constructor(Firestore: typeof import("@google-cloud/firestore").Firestore) {
    // On Cloud Run the service account provides credentials; no keys in the code or env.
    this.db = new Firestore({ databaseId: config.firestoreDatabase, ignoreUndefinedProperties: true });
  }
  async get<T>(p: string) {
    const snap = await this.db.doc(p).get();
    return snap.exists ? (snap.data() as T) : null;
  }
  async set<T extends object>(p: string, d: T) {
    await this.db.doc(p).set(d as FirebaseFirestore.DocumentData);
  }
  async remove(p: string) {
    await this.db.doc(p).delete();
  }
  async list<T>(c: string) {
    const snap = await this.db.collection(c).get();
    return snap.docs.map((d) => d.data() as T);
  }
  async query<T>(c: string, field: string, op: Op, value: string | number | boolean) {
    const snap = await this.db.collection(c).where(field, op, value).get();
    return snap.docs.map((d) => d.data() as T);
  }
  async update<T extends object>(p: string, change: (current: T | null) => T | null) {
    const ref = this.db.doc(p);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const next = change(snap.exists ? (snap.data() as T) : null);
      if (next === null) tx.delete(ref);
      else tx.set(ref, next as FirebaseFirestore.DocumentData);
      return next;
    });
  }
}

export async function createStore(): Promise<Store> {
  if (config.store === "firestore") {
    const { Firestore } = await import("@google-cloud/firestore");
    return new FirestoreStore(Firestore);
  }
  return new FileStore();
}
