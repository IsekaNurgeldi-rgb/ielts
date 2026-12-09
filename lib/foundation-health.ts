import "server-only";
import { isPreview, service, supabaseReady } from "./auth";

export async function foundationHealth() {
  const unavailable = (database: string) => ({ database, ready: false, revision: null, schema: false, activation: false, privateBuckets: false, storage: false });
  if (!supabaseReady()) return unavailable(isPreview() ? "local-preview" : "unconfigured");
  try {
    const db = service();
    const { error } = await db.from("exams").select("id", { head: true }).limit(1).abortSignal(AbortSignal.timeout(4000));
    if (error) return unavailable("unavailable");
    const [migration, ...buckets] = await Promise.all([
      db.rpc("br_foundation_health").abortSignal(AbortSignal.timeout(4000)),
      ...["bandroom-materials", "bandroom-recordings"].map(id => db.storage.getBucket(id)),
    ]);
    const data = migration.data;
    const schema = data?.schema === true;
    const activation = data?.activation === true;
    const privateBuckets = data?.private_buckets === true;
    const storage = buckets.every(bucket => !bucket.error && bucket.data?.public === false);
    const revision = data?.revision === 3 ? 3 : null;
    return { database: "reachable", ready: revision === 3 && schema && activation && privateBuckets && storage, revision, schema, activation, privateBuckets, storage };
  } catch {
    return unavailable("unavailable");
  }
}
