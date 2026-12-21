import { createApi } from "@/server/api/app";
import { auth } from "@/server/auth";
import { db, dbReady } from "@/server/db";

const api = createApi({
  db,
  resolveUserId: async (req) => {
    await dbReady();
    const s = await auth.api.getSession({ headers: req.headers });
    return s?.user.id ?? null;
  },
});

const handler = (req: Request) => api.fetch(req);
export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };
