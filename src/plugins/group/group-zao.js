/**
 * @file zao - automated messages pausing for human replies
 * (ported from ZAO-PY commands/zao.py; command name stays `zao`)
 * @module plugins/group/zao
 * @description Legacy syntax: zao [message] [minSec] [maxSec], plus the
 * -t/-m flag syntax from the engine parser. Pauses after 3 consecutive
 * sends; finale 😂 after 16 minutes of silence, then leaves groups.
 * Shares the EngineManager with group-engine.js.
 */

import {
    MAX_INTERVAL_MS,
    MIN_INTERVAL_MS,
    engineManager,
    formatDelay,
    parseEngineArgs,
    statusDelay,
} from "#lib/zao-engine.js";

const DEFAULT_MESSAGE = "🌸 مرحباً!";
const CONSECUTIVE_LIMIT = 3;

function legacyConfig(raw, previousMessage) {
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length && ["on", "start", "تشغيل", "تفعيل"].includes(parts[0].toLowerCase())) {
        parts.shift();
    }
    const seconds = [];
    while (parts.length && seconds.length < 2 && /^\d+$/.test(parts.at(-1))) {
        seconds.unshift(Number(parts.pop()));
    }
    let low;
    let high;
    if (seconds.length === 2) [low, high] = seconds;
    else if (seconds.length === 1) low = high = seconds[0];
    else low = high = 60;

    const lowMs = low * 1000;
    const highMs = high * 1000;
    if (lowMs < MIN_INTERVAL_MS || highMs > MAX_INTERVAL_MS || lowMs > highMs) {
        return "الفاصل يجب أن يكون من 5 ثوانٍ إلى 24 ساعة، والحد الأدنى لا يتجاوز الأعلى.";
    }
    const message = parts.join(" ").trim() || previousMessage || DEFAULT_MESSAGE;
    return {
        message,
        config: {
            mode: lowMs !== highMs ? "random" : "fixed",
            fixedMs: lowMs === highMs ? lowMs : null,
            minMs: lowMs,
            maxMs: highMs,
        },
    };
}

let handler = async (m, { sock, text, usedPrefix }) => {
    const chatId = m.chat;
    const raw = (text || "").trim();
    const action = raw.toLowerCase();

    if (["", "status", "الحالة"].includes(action)) {
        const state = engineManager.state(chatId);
        if (!state?.enabled) return m.reply("💤 zao غير مفعّل في هذه المحادثة.");
        const phase = state.paused ? "⏸ متوقف مؤقتاً وينتظر رداً بشرياً" : "▶️ نشط";
        return m.reply(
            `😈 zao — ${phase}\n` +
                `📝 الرسالة: ${state.message}\n` +
                `⏱️ الفاصل: ${statusDelay(state)}\n` +
                `🔢 الرسائل المتتالية: ${state.consecutive || 0}/${state.consecutiveLimit || CONSECUTIVE_LIMIT}`
        );
    }

    if (["off", "stop", "إيقاف", "ايقاف", "تعطيل"].includes(action)) {
        if (engineManager.stop(chatId)) return m.reply("✅ تم إيقاف zao.");
        return m.reply("ℹ️ zao غير مفعّل في هذه المحادثة.");
    }

    let message;
    let config;
    if (raw.toLowerCase().split(/\s+/).some((t) => t === "-t" || t === "-m")) {
        const parsed = parseEngineArgs(raw, usedPrefix);
        if (parsed.error) return m.reply(`❌ ${parsed.error}`);
        if (!parsed.message) {
            return m.reply(`❌ الرسالة مطلوبة. مثال: ${usedPrefix}zao on -t 60s -m مرحباً`);
        }
        message = parsed.message;
        config = { ...parsed.config };
    } else {
        const previous = engineManager.state(chatId);
        const parsed = legacyConfig(raw, previous?.message);
        if (typeof parsed === "string") return m.reply(`❌ ${parsed}`);
        message = parsed.message;
        config = parsed.config;
    }

    config.consecutiveLimit = CONSECUTIVE_LIMIT;
    config.finale = "😂";
    config.leaveOnFinaleFailure = true;
    config.isGroup = Boolean(m.isGroup);
    await engineManager.start(sock, chatId, message, config);
    return m.reply(
        "✅ تم تفعيل zao\n" +
            `📝 الرسالة: ${message}\n` +
            `⏱️ الفاصل: ${formatDelay(config.minMs || config.fixedMs || 0)}` +
            (config.mode === "random" ? `–${formatDelay(config.maxMs)}` : "") +
            "\n🧠 يتوقف بعد 3 رسائل متتالية حتى يرد شخص.\n" +
            "⏳ إذا استمر الصمت 16 دقيقة، يرسل 😂 ثم يغادر المجموعة."
    );
};

handler.help = ["zao [الرسالة] [الفاصل الأدنى] [الفاصل الأعلى] | zao off | zao status"];
handler.tags = ["group"];
handler.command = /^(zao|luc|لوسيفر)$/iu;
handler.admin = true;

export default handler;
