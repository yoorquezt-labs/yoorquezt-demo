"use strict";
/**
 * YoorQuezt SDK Example — TypeScript
 *
 * Submit a protected transaction and subscribe to auction results.
 *
 * Usage:
 *   npx tsc && node dist/submit-tx.js
 *
 * Requires local gateway running on ws://localhost:9099
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http = __importStar(require("http"));
const https = __importStar(require("https"));
const ws_1 = __importDefault(require("ws"));
const GATEWAY_URL = process.env.GATEWAY_URL || "https://gateway-testnet.yoorquezt.io";
const GATEWAY_WS = process.env.GATEWAY_WS || "wss://gateway-testnet.yoorquezt.io/ws";
function rpc(method, params = {}) {
    return new Promise((resolve, reject) => {
        const url = `${GATEWAY_URL}/rpc`;
        const mod = url.startsWith("https") ? https : http;
        const body = JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params });
        const req = mod.request(url, {
            method: "POST",
            timeout: 10000,
            headers: {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(body),
            },
        }, (res) => {
            let data = "";
            res.on("data", (chunk) => (data += chunk));
            res.on("end", () => {
                try {
                    resolve(JSON.parse(data));
                }
                catch {
                    resolve(data);
                }
            });
        });
        req.on("timeout", () => { req.destroy(); reject(new Error("request timeout (10s)")); });
        req.on("error", reject);
        req.write(body);
        req.end();
    });
}
async function main() {
    console.log("Connecting to YoorQuezt Gateway...");
    console.log(`  HTTP: ${GATEWAY_URL}/rpc`);
    console.log(`  WS:   ${GATEWAY_WS}\n`);
    // 1. Submit a protected transaction
    console.log("1. Submitting protected transaction...");
    const protectResult = await rpc("mev_protectTx", {
        raw_tx: "0xf86c0a8502540be400825208947a250d5630b4cf539739df2c5dacb4c659f2488d880de0b6b3a764000080",
        chain: "ethereum",
    });
    console.log("   Protected:", JSON.stringify(protectResult, null, 2));
    // 2. Submit a bundle
    console.log("\n2. Submitting MEV bundle...");
    const bundleResult = await rpc("mev_sendBundle", {
        bid_wei: "1000",
        bundle_id: "demo-bundle",
        transactions: [
            { chain: "ethereum", payload: "0xf86c0a850254...", tx_id: "tx1" },
        ],
    });
    console.log("   Bundle:", JSON.stringify(bundleResult, null, 2));
    // 3. Subscribe to auction results via WebSocket
    console.log("\n3. Subscribing to auction results...");
    const ws = new ws_1.default(GATEWAY_WS);
    ws.on("open", () => {
        ws.send(JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "mev_subscribe",
            params: { topic: "auction" },
        }));
    });
    ws.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        if (msg.method === "mev_subscription") {
            console.log("   Auction result:", JSON.stringify(msg.params, null, 2));
        }
        else {
            console.log("   Response:", JSON.stringify(msg));
        }
    });
    // 4. Check platform health
    console.log("\n4. Platform health...");
    const health = await rpc("mev_health");
    console.log("   Health:", JSON.stringify(health, null, 2));
    // Keep alive for 10 seconds to receive auction results
    console.log("\nListening for 10 seconds...");
    await new Promise((resolve) => setTimeout(resolve, 10000));
    ws.close();
    console.log("Done.");
}
main().catch(console.error);
