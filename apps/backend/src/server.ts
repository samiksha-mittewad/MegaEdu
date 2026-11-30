import "dotenv/config";
import { app, db } from "./app.js";
import { startDeadlineReminders } from "./modules/student/deadlines.js";

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "127.0.0.1";
const stopReminders = startDeadlineReminders(db);
const server = app.listen(port, host, () => console.log(`MEGA'S API listening on ${host}:${port}`));
const shutdown = () => {
  const pending = stopReminders();
  server.close(async () => {
    await pending;
    await db.$disconnect();
  });
};
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
