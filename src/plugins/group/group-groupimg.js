/**
 * @file Group picture lock (ported from ZAO-PY commands/groupimg.py)
 * @module plugins/group/groupimg
 * @description Locks the group picture from a URL or a replied image and
 * restores it when changed (poll). Images persist under
 * src/database/groupimg/. Bot must be a group admin.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const POLL_MS = 60_000;
const timers = new Map();
const IMG_DIR = join(process.cwd(), "src", "database", "groupimg");

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const fileFor = (chatId) => join(IMG_DIR, `${String(chatId).replace(/[^A-Za-z0-9]/g, "_")}.jpg`);

function isPrivateHost(hostname) {
    const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
        return true;
    }
    return /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host);
}

function validateImageUrl(raw) {
    let url;
    try {
        url = new URL(String(raw));
    } catch {
        return [false, "رابط غير صالح"];
    }
    if (!["http:", "https:"].includes(url.protocol)) return [false, "يسمح فقط بروابط http/https"];
    if (!url.hostname || isPrivateHost(url.hostname)) return [false, "رابط غير مسموح"];
    return [true, ""];
}

async function fetchImage(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`fetch ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) throw new Error("too large");
    return buf;
}

function stopLock(chatId) {
    const handle = timers.get(chatId);
    if (handle) {
        clearInterval(handle);
        timers.delete(chatId);
    }
    const section = zaoSection("groupimg");
    const existed = chatId in section;
    delete section[chatId];
    saveZaoStore();
    return existed;
}

function startPoller(sock, chatId) {
    if (timers.has(chatId)) return;
    const handle = setInterval(async () => {
        try {
            const file = fileFor(chatId);
            if (!existsSync(file)) return;
            const stored = readFileSync(file);
            const url = await sock.profilePictureUrl(chatId, "image").catch(() => null);
            if (!url) return;
            const current = await fetchImage(url).catch(() => null);
            if (current && sha(current) !== sha(stored)) {
                await sock.updateProfilePicture(chatId, stored).catch(() => {});
            }
        } catch {}
    }, POLL_MS);
    if (typeof handle?.unref === "function") handle.unref();
    timers.set(chatId, handle);
}

let handler = async (m, { sock, args, usedPrefix }) => {
    const chatId = m.chat;
    const sub = String(args?.[0] || "").toLowerCase();
    const section = zaoSection("groupimg");

    if (sub === "off") {
        stopLock(chatId);
        return m.reply("✅ تم إيقاف قفل صورة المجموعة.");
    }
    if (sub === "status") {
        return m.reply(chatId in section ? "✅ صورة المجموعة مقفلة." : "❌ غير مقفلة.");
    }

    let imageBytes = null;
    const urlArg = (args || []).find((a) => /^https?:\/\//i.test(String(a)));
    if (urlArg) {
        const [ok, error] = validateImageUrl(urlArg);
        if (!ok) return m.reply(`❌ ${error}`);
        try {
            imageBytes = await fetchImage(urlArg);
        } catch (error) {
            return m.reply(`❌ فشل: ${error.name || "Error"}`);
        }
    }
    if (!imageBytes && m.quoted?.download) {
        try {
            const buf = await m.quoted.download();
            if (buf?.length <= MAX_IMAGE_BYTES) imageBytes = buf;
        } catch {}
    }
    if (!imageBytes) {
        return m.reply(`❌ أرسل صورة أو رابط صورة. الاستخدام: ${usedPrefix}groupimg <url> | reply صورة`);
    }

    mkdirSync(IMG_DIR, { recursive: true });
    writeFileSync(fileFor(chatId), imageBytes);
    section[chatId] = true;
    saveZaoStore();
    try {
        await sock.updateProfilePicture(chatId, imageBytes);
    } catch (error) {
        return m.reply(`⚠️ تم حفظ قفل صورة المجموعة، لكن فشل تطبيقها الآن: ${error.name || "Error"}`);
    }
    startPoller(sock, chatId);
    return m.reply("✅ تم قفل صورة المجموعة وتم تطبيقها.");
};

handler.init = async () => {
    const sock = global.sock;
    if (!sock) return;
    for (const chatId of Object.keys(zaoSection("groupimg"))) {
        if (existsSync(fileFor(chatId))) startPoller(sock, chatId);
    }
};

handler.cleanup = async () => {
    for (const handle of timers.values()) clearInterval(handle);
    timers.clear();
};

handler.help = ["groupimg [url|reply صورة] | groupimg off | groupimg status"];
handler.tags = ["group"];
handler.command = /^(groupimg|gcimg|imglock)$/iu;
handler.group = true;
handler.admin = true;

export default handler;
