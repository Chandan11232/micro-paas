require("dotenv").config();
const express = require("express");
const http = require("http");
const httpProxy = require("http-proxy");
const Docker = require("dockerode");
const fs = require("fs-extra");
const path = require("path");
const cors = require("cors");
const Ajv = require("ajv");
const { Server } = require("socket.io");
const { Sequelize, DataTypes } = require("sequelize");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// ==========================================
// 1. INFRASTRUCTURE & PERSISTENCE
// ==========================================
const docker = new Docker();
const ajv = new Ajv();
const sequelize = new Sequelize({
  dialect: "sqlite",
  storage: "./database.sqlite",
  logging: false,
});

const App = sequelize.define("App", {
  name: DataTypes.STRING,
  port: DataTypes.INTEGER,
  status: DataTypes.STRING,
  containerId: DataTypes.STRING,
});
sequelize.sync();

// Validation
const schema = {
  type: "object",
  properties: {
    server_js: { type: "string", minLength: 10 },
    package_json: { type: "string", minLength: 5 },
  },
  required: ["server_js", "package_json"],
  additionalProperties: false,
};
const validate = ajv.compile(schema);
const ensureString = (data) =>
  typeof data === "object" ? JSON.stringify(data, null, 2) : String(data);

app.use(express.json());
app.use(cors());
app.use((req, res, next) => {
  req.io = io;
  next();
});

// ==========================================
// 2. THE REVERSE PROXY LAYER
// ==========================================
const proxy = httpProxy.createProxyServer({});
const proxyServer = http.createServer(async (req, res) => {
  const host = req.headers.host;
  if (!host) return res.writeHead(400).end("Missing Host header");
  const subdomain = host.split(".")[0];
  const appRecord = await App.findOne({
    where: { containerId: subdomain, status: "running" },
  });

  if (!appRecord) return res.writeHead(404).end("App not found.");
  proxy.web(
    req,
    res,
    { target: `http://localhost:${appRecord.port}` },
    (err) => {
      res.writeHead(502).end("Bad Gateway.");
    },
  );
});

// ==========================================
// 3. AI GENERATION ENGINE
// ==========================================
async function generateAppCode(userPrompt) {
  const systemPrompt = `You are a DevOps AI. 
1. Respond ONLY with valid JSON {"server_js": "...", "package_json": "..."}. 
2. The "package_json" MUST be a stringified JSON containing at least these dependencies: {"express": "^4.18.2", "cors": "^2.8.5"}. 
3. NO markdown, NO conversational text.`;
  const response = await fetch("http://localhost:11434/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "llama3.2",
      prompt: `${systemPrompt}\n\nUser Request: ${userPrompt}`,
      format: "json",
      stream: false,
    }),
  });
  if (!response.ok) throw new Error(`Ollama API error: ${response.status}`);
  const data = await response.json();
  return JSON.parse(data.response);
}

// ==========================================
// 4. THE ORCHESTRATOR
// ==========================================
app.post("/deploy", async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: "Missing prompt" });

  const projectId = `app_${Date.now()}`;
  const projectDir = path.join(__dirname, "temp_builds", projectId);
  const volumeDir = path.join(__dirname, "volumes", projectId);

  req.io.emit("status", "🚀 Building...");

  try {
    const generatedCode = await generateAppCode(prompt);
    if (!validate(generatedCode)) throw new Error("Invalid AI format");

    await fs.ensureDir(projectDir);
    await fs.ensureDir(volumeDir);

    // 🛡️ THE WRAPPER PATTERN: Guarantees 'app' and 'express' exist
    const finalServerCode = `
const express = require('express');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());

${generatedCode.server_js}

app.listen(3000, '0.0.0.0', () => console.log('Server is alive!'));
    `;

    // 🛡️ BULLETPROOF PACKAGE.JSON
    let finalPackageCode;
    try {
      JSON.parse(generatedCode.package_json);
      finalPackageCode = generatedCode.package_json;
    } catch {
      finalPackageCode = JSON.stringify({
        name: "ai-app",
        dependencies: { express: "^4.18.2", cors: "^2.8.5" },
      });
    }

    await fs.writeFile(path.join(projectDir, "server.js"), finalServerCode);
    await fs.writeFile(path.join(projectDir, "package.json"), finalPackageCode);
    await fs.writeFile(
      path.join(projectDir, "Dockerfile"),
      `FROM node:18-alpine\nWORKDIR /app\nCOPY . .\nRUN npm install\nRUN mkdir -p /app/data\nEXPOSE 3000\nCMD ["node", "server.js"]`,
    );

    const tarStream = await docker.buildImage(
      { context: projectDir, src: ["server.js", "package.json", "Dockerfile"] },
      { t: projectId },
    );
    await new Promise((r, j) =>
      docker.modem.followProgress(tarStream, (e, res) => (e ? j(e) : r(res))),
    );

    const hostPort = Math.floor(Math.random() * 1000) + 4000;
    const container = await docker.createContainer({
      Image: projectId,
      name: projectId,
      HostConfig: {
        PortBindings: { "3000/tcp": [{ HostPort: hostPort.toString() }] },
        Binds: [`${volumeDir}:/app/data`],
      },
    });
    await container.start();

    await App.create({
      name: prompt.substring(0, 30),
      port: hostPort,
      status: "running",
      containerId: projectId,
    });
    await fs.remove(projectDir);

    const proxyUrl = `http://${projectId}.localhost:8080`;
    req.io.emit("status", "✅ Success: " + proxyUrl);
    res.json({ success: true, url: proxyUrl });
  } catch (error) {
    req.io.emit("status", "❌ Error: " + error.message);
    res.status(500).json({ error: error.message });
  }
});

server.listen(9000, () => console.log("🔥 Orchestrator on 9000"));
proxyServer.listen(8080, () => console.log("🌐 Proxy on 8080"));
