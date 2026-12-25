import { Hono } from "hono";
import { selfTag } from "../../shared/self.ts";
import { type SettingsUpdate, settingsUpdateSchema } from "../../shared/settings.ts";
import { versionInfo } from "../../shared/version.ts";
import { type DemoDeps, notInDemo } from "./deps.ts";
import { DEMO_HOME, type DemoState } from "./store.ts";

/** What only the computer has (scanning folders, the timer, a token, Imageladen itself) answers `not_in_demo` */

const view = (settings: DemoState["settings"]) => ({
  ...settings,
  githubToken: { set: false, fromEnvironment: false, refused: false },
  dailyCheck: true,
  openAppImages: null,
  home: DEMO_HOME,
});

/** Settings the demo keeps; the rest changes the computer */
const keep = ({ githubToken, dailyCheck, openAppImages, ...rest }: SettingsUpdate) => ({
  rest,
  refused: githubToken !== undefined || dailyCheck !== undefined || openAppImages !== undefined,
});

export const systemRoutes = (deps: DemoDeps) =>
  new Hono()
    .get("/version", (c) => c.json(versionInfo, 200))
    .get("/settings", (c) => c.json(view(deps.store.read().settings), 200))
    .put("/settings", async (c) => {
      const parsed = settingsUpdateSchema.safeParse(await c.req.json());
      if (!parsed.success) return c.json({ code: "invalid_input" }, 400);
      const { rest, refused } = keep(parsed.data);
      if (refused) return c.json(notInDemo, 409);
      const state = deps.store.write((current) => ({
        ...current,
        settings: { ...current.settings, ...rest },
      }));
      return c.json(view(state.settings), 200);
    })
    .get("/scan", (c) => c.json([], 200))
    .post("/scan/adopt", (c) => c.json(notInDemo, 409))
    .post("/sources/github/preview", (c) => c.json(notInDemo, 409))
    .get("/self", (c) =>
      c.json({ running: selfTag(versionInfo.version), installed: null, update: null }, 200),
    )
    .post("/self/restart", (c) => c.json(notInDemo, 409));
