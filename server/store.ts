import fs from "fs";
import path from "path";
import { config } from "./config.ts";

// A tiny document store with one interface and two backends:
// Firestore on the live site, and a JSON file for local development.
// Every path the API uses starts with users/{verified user id}, so one person can never reach another's data.

export interface Store {
  get<T>(docPath: string): Promise<T | null>;
  set<T extends object>(docPath: string, data: T): Promise<void>;
  remove(docPath: string): Promise<void>;
  list<T>(collectionPath: string): Promise<T[]>;
}

class FileStore implements Store {
  private file = path.resolve(process.env.DEV_DATA_FILE || "dev-data.json");
  private data: Record<string, unknown> = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, "utf8")) : {};
  private save() {
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }
  async get<T>(p: string) {
    return (this.data[p] as T) ?? null;
  }
  async set<T extends object>(p: string, d: T) {
    this.data[p] = d;
    this.save();
  }
  async remove(p: string) {
    delete this.data[p];
    this.save();
  }
  async list<T>(c: string) {
    const prefix = c + "/";
    return Object.entries(this.data)
      .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/"))
      .map(([, v]) => v as T);
  }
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
}

export async function createStore(): Promise<Store> {
  if (config.store === "firestore") {
    const { Firestore } = await import("@google-cloud/firestore");
    return new FirestoreStore(Firestore);
  }
  return new FileStore();
}

/** In-memory store for tests */
export class MemoryStore implements Store {
  data = new Map<string, unknown>();
  async get<T>(p: string) {
    return (this.data.get(p) as T) ?? null;
  }
  async set<T extends object>(p: string, d: T) {
    this.data.set(p, structuredClone(d));
  }
  async remove(p: string) {
    this.data.delete(p);
  }
  async list<T>(c: string) {
    const prefix = c + "/";
    return [...this.data.entries()].filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/")).map(([, v]) => v as T);
  }
}
