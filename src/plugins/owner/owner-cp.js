/**
 * @file Simplified control-panel status (adapted from ZAO-PY commands/cp.py)
 * @module plugins/owner/cp
 * @description The python cp is a full interactive Messenger panel; on
 * WhatsApp this is a read-only status overview (existing owner commands
 * handle the actions). Owner only.
 */

import { engineManager } from "#lib/zao-engine.js";
import { zaoSection } from "#lib/zao-store.js";

function formatUptime(seconds) {
    const total = Math.max(0, Math.trunc(seconds));
    const days = Math.trunc(total / 86400);
    const hours = Math.trunc((total % 86400) / 3600);
    const minutes = Math.trunc((total % 3600) / 60);
    const secs = total % 60;
    const chunks = [];
    if (days) chunks.push(`${days}d`);
    if (days || hours) chunks.push(`${hours}h`);
    if (days || hours || minutes) chunks.push(`${minutes}m`);
    chunks.push(`${secs}s`);
    return chunks.join(" ");
}

let handler = async (m, { sock }) => {
    const botId = String(sock.user?.id || "unknown").split("@")[0].split(":")[0];
    const engines = engineManager.listStates();
    const engineLines = engines.length
        ? engines
              .map(
                  (s) =>
                      `• ${s.threadID}: ${s.paused ? "⏸ متوقف" : "▶️ نشط"} — "${String(s.message).slice(0, 40)}" (${s.consecutive || 0}/${s.consecutiveLimit || 1})`
              )
              .join("\n")
        : "لا توجد محركات نشطة";
    const nmCount = Object.keys(zaoSection("nm")).length;
    const imgCount = Object.keys(zaoSection("groupimg")).length;
    const addlockCount = Object.keys(zaoSection("addlock")).length;
    const akekage = zaoSection("akekage");

    return m.reply(
        "🎛️ لوحة تحكم zao\n" +
            "━━━━━━━━━━━━━\n" +
            `🤖 البوت: ${botId}\n` +
            `⏱️ الأبتايم: ${formatUptime(process.uptime())}\n` +
            `🧩 الأوامر المحمّلة: ${Object.keys(global.plugins || {}).length}\n` +
            `📡 الاتصال: ${sock.ws?.isOpen ? "🟢 متصل" : "🔴 غير متصل"}\n` +
            `🔒 قفل الأوامر العامة: ${global.__zaoPublicLock ? "🟢 ON" : "⚪ OFF"}\n` +
            `🔇 وضع الصمت: ${global.__zaoSilent ? "🟢 ON" : "⚪ OFF"}\n` +
            `🔤 أقفال الأسماء: ${nmCount} | 🖼️ أقفال الصور: ${imgCount} | 👥 AddLock: ${addlockCount}\n` +
            `📦 مجموعة مصدر Akekage: ${akekage.sourceGroupId || "غير محددة"}\n\n` +
            `⚙️ المحركات (${engines.length}):\n${engineLines}`
    );
};

handler.help = ["cp"];
handler.tags = ["owner"];
handler.command = /^(cp|control|panel|لوحة|تحكم)$/iu;
handler.owner = true;

export default handler;
