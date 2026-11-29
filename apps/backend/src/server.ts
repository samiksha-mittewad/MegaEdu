import "dotenv/config";
import { app } from "./app.js";
const port=Number(process.env.PORT??4000);
const server=app.listen(port,()=>console.log(`MEGA'S API listening on ${port}`));
const shutdown=()=>server.close(()=>process.exit(0));
process.on("SIGTERM",shutdown);process.on("SIGINT",shutdown);
