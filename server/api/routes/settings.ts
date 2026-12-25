import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type { ApiError } from "../../../shared/errors.ts";
import { settingsUpdateSchema } from "../../../shared/settings.ts";
import type { Context } from "../../context.ts";
import { bringsRefusedToken } from "../../github/index.ts";
import { applySettings, settingsView } from "../../settings/apply.ts";
import { invalidBody } from "./failure.ts";

/** The settings page (PLAN.md, "Part 3: API"): the token is written here but never read back */
export const settingsRoutes = (ctx: Context) =>
  new Hono()
    .get("/settings", (c) => c.json(settingsView(ctx), 200))
    .put("/settings", zValidator("json", settingsUpdateSchema, invalidBody), async (c) => {
      const update = c.req.valid("json");
      if (await bringsRefusedToken(ctx, update))
        return c.json({ code: "token_refused" } satisfies ApiError, 409);
      const { settings, timer, handler } = applySettings(ctx, update);
      if (handler && !handler.ok)
        return c.json({ code: handler.code, params: { output: handler.output } } satisfies ApiError, 409);
      // The other settings are stored even when systemctl refuses the timer
      if (timer && !timer.ok)
        return c.json({ code: "timer_failed", params: { output: timer.output } } satisfies ApiError, 409);
      return c.json(
        { ...settings, running: settings.dailyCheck && timer?.ok ? timer.running : undefined },
        200,
      );
    });
