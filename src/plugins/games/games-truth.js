/**
 * @file Truth or dare (ported from ZAO-PY commands/truth.py)
 * @module plugins/games/truth
 */

import { DARES, TRUTHS, pick } from "#lib/zao-games-data.js";

const pending = new Map();
const TRUTH_WORDS = new Set(["س", "صراحة", "truth", "t"]);
const DARE_WORDS = new Set(["ج", "جرأة", "dare", "d"]);
const TTL_MS = 120_000;

function modeFor(word) {
    const lowered = String(word || "").trim().toLowerCase();
    if (TRUTH_WORDS.has(lowered)) return "truth";
    if (DARE_WORDS.has(lowered)) return "dare";
    return null;
}

function prompt(mode) {
    return mode === "truth"
        ? `🟢 صراحة\n━━━━━━━━━━━━━\n${pick(TRUTHS)}`
        : `🔴 جرأة\n━━━━━━━━━━━━━\n${pick(DARES)}`;
}

const ASK_TEXT =
    "🎮 صراحة أو جرأة\n━━━━━━━━━━━━━\nرد بـ:\n• س — صراحة (سؤال)\n• ج — جرأة (تحدي)";

let handler = async (m, { args }) => {
    const mode = modeFor(args?.[0] || "");
    if (mode) return m.reply(prompt(mode));
    const sent = await m.reply(ASK_TEXT);
    pending.set(m.chat, {
        starter: m.sender,
        promptId: sent?.key?.id || "",
        expires: Date.now() + TTL_MS,
    });
};

handler.all = async function (m) {
    const p = pending.get(m.chat);
    if (!p) return;
    if (Date.now() > p.expires) {
        pending.delete(m.chat);
        return;
    }
    if (m.sender !== p.starter) return;
    if (m.key?.id && p.promptId && m.key.id === p.promptId) return;
    const text = (m.text || "").trim();
    if (!text || /^[/.!]/.test(text)) return;
    const quotedId = m.message?.extendedTextMessage?.contextInfo?.stanzaId;
    if (quotedId && p.promptId && quotedId !== p.promptId) return;

    const mode = modeFor(text);
    if (mode) {
        pending.delete(m.chat);
        return m.reply(prompt(mode));
    }
    const sent = await m.reply("⚠️ اختار س ولا ج فقط.");
    p.promptId = sent?.key?.id || p.promptId;
    p.expires = Date.now() + TTL_MS;
};

handler.cleanup = async () => pending.clear();

handler.help = ["صراحة | صراحة س | صراحة ج"];
handler.tags = ["games"];
handler.command = /^(صراحة|truth)$/iu;

export default handler;
