/**
 * @file Automated-message engine command (ported from ZAO-PY commands/engine.py)
 * @module plugins/group/engine
 * @description Delegates to the shared EngineManager (src/lib/zao-engine.js).
 * The `all` hook feeds human activity into the manager so engines pause
 * only while genuinely silent.
 */

import {
    engineManager,
    formatDelay,
    parseEngineArgs,
    statusDelay,
} from "#lib/zao-engine.js";

let handler = async (m, { sock, text, usedPrefix }) => {
    attachObserver(sock);
    const chatId = m.chat;
    const parsed = parseEngineArgs(text || "", usedPrefix);

    if (parsed.action === "status") {
        const state = engineManager.state(chatId);
        const enabled = Boolean(state?.enabled);
        const status = enabled ? "✅ مفعّل" : "❌ معطّل";
        const phase = !enabled
            ? "متوقف"
            : state.paused
              ? "⏸ متوقف مؤقتاً (ينتضر رداً بشرياً أو رسالة النهاية)"
              : "▶️ يرسل";
        const message = state?.message || "غير محدد";
        const interval = state ? statusDelay(state) : "غير محدد";
        const finale = state?.finale || "😂 (افتراضي)";
        const consecutive = enabled
            ? `${state.consecutive || 0}/${state.consecutiveLimit || 1}`
            : "0/1";
        return m.reply(
            "⚙️ حالة المحرك:\n" +
                `الحالة: ${status}\n` +
                `الطور: ${phase}\n` +
                `الرسالة: ${message}\n` +
                `الفاصل: ${interval}\n` +
                `رسائل متتالية: ${consecutive}\n` +
                `رسالة النهاية: ${finale}\n\n` +
                "الاستخدام:\n" +
                `${usedPrefix}engine on -t 60s -m hi!\n` +
                `${usedPrefix}engine on -t r 60s-3m -m hi! -f bye\n` +
                `${usedPrefix}engine on -t r -m hi!\n` +
                `${usedPrefix}engine off`
        );
    }

    if (parsed.action === "off") {
        if (!engineManager.state(chatId)?.enabled) {
            return m.reply("⚠️ المحرك معطّل في هذه المحادثة أصلاً.");
        }
        engineManager.stop(chatId);
        return m.reply("✅ تم إيقاف المحرك.");
    }

    if (parsed.error) return m.reply(`❌ ${parsed.error}`);
    if (!parsed.message) return m.reply("❌ رسالة المحرك مفقودة (-m).");

    const config = { ...parsed.config, isGroup: Boolean(m.isGroup) };
    await engineManager.start(sock, chatId, parsed.message, config);
    const timing =
        config.mode === "random"
            ? `عشوائي ${formatDelay(config.minMs || 0)}-${formatDelay(config.maxMs || 0)}`
            : formatDelay(config.fixedMs || 0);
    return m.reply(
        "✅ تم تفعيل المحرك\n" +
            `📝 الرسالة: ${parsed.message}\n` +
            `⏱️ الفاصل: ${timing}\n` +
            `🏁 النهاية: ${config.finale || "😂 (افتراضي)"}\n` +
            "🧠 يتوقف بعد رسالة واحدة بدون رد، ثم ينتظر 16 دقيقة صمت، " +
            "يرسل رسالة النهاية ويغادر إذا كانت المحادثة مجموعة."
    );
};

handler.all = async function (m) {
    engineManager.observe(m);
};

const observedSockets = new WeakSet();

function attachObserver(sock) {
    if (!sock?.ev?.on || observedSockets.has(sock)) return;
    observedSockets.add(sock);
    sock.ev.on("messages.upsert", ({ messages }) => {
        for (const m of messages || []) {
            try {
                engineManager.observe(m);
            } catch {}
        }
    });
}

handler.init = async () => {
    if (global.sock) {
        attachObserver(global.sock);
        engineManager.restore(global.sock);
    }
};

handler.cleanup = async () => {
    engineManager.cleanup();
};

handler.help = ["engine on -t 60s -m hi! -f bye | engine off"];
handler.tags = ["group"];
handler.command = /^(engine|محرك|auto)$/iu;
handler.admin = true;

export default handler;
