import { computeStatus } from "./policy-engine.js";

const policiesPath = process.argv[2];
const status = computeStatus(policiesPath);
process.stdout.write(JSON.stringify(status, null, 2) + "\n");


