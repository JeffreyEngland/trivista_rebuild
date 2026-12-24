import { createApp } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./migrate.js";

async function main() {
  await migrate();
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`AttractionsEmbed API listening on http://localhost:${config.port}`);
    if (config.filemaker.mock || config.embed.mock) {
      console.log("Mock mode is on for FileMaker and/or Embed. Venue LAN calls are skipped.");
    }
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
