import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function localApiProxyPlugin(env: Record<string, string>): Plugin {
  return {
    name: "local-api-proxy",
    configureServer(server) {
      if (env.GEMINI_API_KEY) process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
      if (env.GROQ_API_KEY) process.env.GROQ_API_KEY = env.GROQ_API_KEY;
      if (env.USE_COSYVOICE === "true") {
        process.env.LOCAL_TTS_URL = env.LOCAL_TTS_URL || "http://127.0.0.1:5055/tts";
      }

      server.middlewares.use("/api/coach", async (req, res, next) => {
        if (req.method !== "POST") return next();
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString("utf8");
          const parsedBody = rawBody ? JSON.parse(rawBody) : {};

          // @ts-expect-error -- untyped JS serverless handler
          const { default: handler } = await import("./api/coach.js");
          const mockReq = {
            method: req.method,
            headers: req.headers,
            socket: req.socket,
            body: parsedBody,
          };
          const mockRes = {
            statusCode: 200,
            status(code: number) {
              this.statusCode = code;
              return this;
            },
            json(payload: unknown) {
              res.statusCode = this.statusCode;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(payload));
            },
          };
          await handler(mockReq, mockRes);
        } catch {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Local proxy error" }));
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  return {
    plugins: [react(), tailwindcss(), viteSingleFile(), localApiProxyPlugin(env)],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
  };
});
