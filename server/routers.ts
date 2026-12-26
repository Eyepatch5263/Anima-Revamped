import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import { systemRouter } from "./_core/systemRouter.js";
import { publicProcedure, router } from "./_core/trpc.js";
import { z } from "zod";
import { findMangaDexByAniList, getMangaDexManifest, getMangaDexTitle } from "./mangadex.js";

const mangaDexId = z.string().uuid();

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  mangaDex: router({
    title: publicProcedure.input(z.object({ id: mangaDexId })).query(({ input }) => getMangaDexTitle(input.id)),
    manifest: publicProcedure.input(z.object({ chapterId: mangaDexId, quality: z.enum(["data", "data-saver"]) })).query(({ input }) => getMangaDexManifest(input.chapterId, input.quality)),
    findByAniList: publicProcedure.input(z.object({
      anilistId: z.number().int().positive(),
      titles: z.array(z.string().trim().min(1).max(200)).min(1).max(8),
      year: z.number().int().nullable().optional(),
    })).query(({ input }) => findMangaDexByAniList(input)),
  }),

});

export type AppRouter = typeof appRouter;
