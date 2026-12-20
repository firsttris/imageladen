import { sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Settings as key and JSON value; validated with Zod where they are read */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
