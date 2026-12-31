/**
 * @file System/bot health report (adapted from ZAO-PY commands/server.py)
 * @module plugins/owner/server
 * @description WhatsApp/Bun equivalents of the python report: uptime,
 * memory, CPU, disk, OS, loaded plugins, connection state. Owner only.
 */

import { statfsSync } from "node:fs";
import os from "node:os";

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

function fmtBytes(num) {
    let size = Number(num) || 0;
    for (const unit of ["B", "KB", "MB", "GB", "TB"]) {
        if (size < 1024 || unit === "TB") {
            return unit === "B" ? `${size.toFixed(0)} ${unit}` : `${size.toFixed(1)} ${unit}`;
        }
        size /= 1024;
    }
    return `${size.toFixed(1)} TB`;
}

function diskLine() {
    try {
        const stats = statfsSync(process.cwd());
        const total = stats.bsize * stats.blocks;
        const free = stats.bsize * stats.bavail;
        const used = total - free;
        if (!total) return "-";
        return `${fmtBytes(used)} / ${fmtBytes(total)} (${((used / total) * 100).toFixed(1)}%)`;
    } catch {
        return "-";
    }
}

let handler = async (m, { sock }) => {
    try {
        const memory = process.memoryUsage();
        const rssMb = memory.rss / (1024 * 1024);
        const cpus = os.cpus();
        const load = os.loadavg();
        const loadLine = load && load.some((v) => v > 0) ? load.map((v) => v.toFixed(2)).join(" / ") : "-";
        const botId = String(sock.user?.id || "unknown").split("@")[0].split(":")[0];
        const cmdCount = Object.keys(global.plugins || {}).length;
        const connected = Boolean(sock.ws?.isOpen);
        const reconnect = global.__reconnect || {};
        const lockOn = Boolean(global.__zaoPublicLock);
        const silentOn = Boolean(global.__zaoSilent);
        const runtime = process.versions.bun ? `Bun ${process.versions.bun}` : `Node ${process.versions.node}`;

        const lines = [
            "🖥️ تقرير السيرفر الكامل",
            "",
            "🤖 البوت",
            `├─ الأبتايم: ${formatUptime(process.uptime())}`,
            `├─ معرف البوت: ${botId}`,
            `├─ الأوامر المحمّلة: ${cmdCount}`,
            `├─ المستمع: ${connected ? "🟢 متصل" : "🔴 غير متصل"}`,
            `├─ محاولات إعادة الاتصال: ${reconnect.attempts || 0}`,
            "",
            "🔒 الحماية",
            `├─ قفل الأوامر العامة: ${lockOn ? "🟢 ON" : "⚪ OFF"}`,
            `└─ وضع الصمت: ${silentOn ? "🟢 ON" : "⚪ OFF"}`,
            "",
            "🧠 الذاكرة (RAM)",
            `└─ البوت: RSS ${rssMb.toFixed(0)}MB`,
            "",
            "⚙️ المعالج (CPU)",
            `├─ النموذج: ${cpus[0]?.model || os.machine?.() || "-"}`,
            `├─ الأنوية: ${cpus.length}`,
            `└─ الحمل: ${loadLine}`,
            "",
            "💿 التخزين",
            `└─ الرئيسي: ${diskLine()}`,
            "",
            "📊 النظام",
            `├─ نظام التشغيل: ${os.platform()} ${os.release()}`,
            `├─ المعمارية: ${os.arch()}`,
            `└─ بيئة التشغيل: ${runtime}`,
        ];
        return m.reply(lines.join("\n"));
    } catch (error) {
        return m.reply(`❌ فشل في جلب معلومات النظام: ${error.name || "Error"}`);
    }
};

handler.help = ["server"];
handler.tags = ["owner"];
handler.command = /^(server|سيرفر)$/iu;
handler.owner = true;

export default handler;
