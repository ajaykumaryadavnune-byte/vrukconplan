import { getStore } from "@netlify/blobs";
import { makePortal } from "../lib/portal-core.mjs";

export default async (req, context) => {
  // test copies of the site never touch the real customer data
  const live = context.deploy?.context === "production", name = live ? "portal" : "portal-test";
  const s = getStore({ name, consistency: "strong" }), fs = getStore({ name: name + "-files", consistency: "strong" });
  const handle = makePortal({
    store: {
      get: async k => { const r = await s.getWithMetadata(k, { type: "json" }); return r && { data: r.data, etag: r.etag }; },
      set: async (k, v, { etag, isNew } = {}) => (await s.setJSON(k, v, etag ? { onlyIfMatch: etag } : isNew ? { onlyIfNew: true } : {})).modified !== false,
      del: k => s.delete(k)
    },
    files: { get: k => fs.get(k, { type: "stream" }), set: (k, b) => fs.set(k, new Blob([b])), del: k => fs.delete(k) },
    setupHash: "5c6ff9b0152bdba654a5f9fd7b2ffe2e02c38e3e4147f98250f2f0c9b87f7931", setupEnd: Date.parse("2027-02-01T00:00:00+05:30")
  });
  return handle(req, context.ip || "unknown");
};
export const config = { path: "/api/portal" };
