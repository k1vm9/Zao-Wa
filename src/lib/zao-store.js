/**
 * @file Shared JSON store for ported zao commands
 * @module lib/zao-store
 * @description Tiny synchronous JSON persistence at src/database/zao.json.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const STORE_PATH = join(process.cwd(), "src", "database", "zao.json");

let cache = null;

function load() {
    if (cache) return cache;
    try {
        if (existsSync(STORE_PATH)) {
            const parsed = JSON.parse(readFileSync(STORE_PATH, "utf8"));
            cache = parsed && typeof parsed === "object" ? parsed : {};
        } else {
            cache = {};
        }
    } catch {
        cache = {};
    }
    return cache;
}

export function getZaoStore() {
    return load();
}

export function zaoSection(name) {
    const store = load();
    if (!store[name] || typeof store[name] !== "object") store[name] = {};
    return store[name];
}

export function saveZaoStore() {
    try {
        mkdirSync(dirname(STORE_PATH), { recursive: true });
        writeFileSync(STORE_PATH, JSON.stringify(load(), null, 2));
        return true;
    } catch {
        return false;
    }
}
