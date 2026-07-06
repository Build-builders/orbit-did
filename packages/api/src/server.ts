import { createApp } from "./app.js";

const PORT = process.env.PORT ?? 8080;

const app = createApp();

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`orbit-did-api listening on :${PORT}`);
  // eslint-disable-next-line no-console
  console.log(`Swagger UI: http://localhost:${PORT}/docs`);
});
