import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

function encodeNativeMessage(obj) {
  const json = Buffer.from(JSON.stringify(obj), "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(json.length, 0);
  return Buffer.concat([header, json]);
}

function decodeNativeMessages(buf) {
  const out = [];
  let b = buf;
  while (b.length >= 4) {
    const len = b.readUInt32LE(0);
    if (b.length < 4 + len) break;
    const body = b.subarray(4, 4 + len);
    out.push(JSON.parse(body.toString("utf8")));
    b = b.subarray(4 + len);
  }
  return out;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// scripts/ -> native-host/
const NATIVE_HOST_ROOT = path.resolve(__dirname, "..");
const hostPath = path.join(NATIVE_HOST_ROOT, "bin", "host");

const child = spawn(hostPath, [], { stdio: ["pipe", "pipe", "pipe"] });
let stdout = Buffer.alloc(0);
let stderr = "";

child.stdout.on("data", (d) => {
  stdout = Buffer.concat([stdout, d]);
});
child.stderr.on("data", (d) => {
  stderr += d.toString("utf8");
});

child.on("exit", (code) => {
  if (stderr.trim()) process.stderr.write(stderr);
  const msgs = decodeNativeMessages(stdout);
  process.stdout.write(JSON.stringify({ exitCode: code, messages: msgs }, null, 2) + "\n");
});

child.on("error", (e) => {
  process.stderr.write(String(e) + "\n");
  process.exitCode = 1;
});

child.stdin.write(encodeNativeMessage({ type: "getStatus" }));
child.stdin.end();


