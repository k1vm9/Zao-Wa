/**
 * @file Group name lock (ported from ZAO-PY commands/nm.py)
 * @module plugins/group/nm
 * @description Polls the group subject and restores the locked name.
 * Bot must be a group admin. Locks persist in zao.json.
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const POLL_MS = 20_000;
const timers = new Map();

function stopLock(chatId) {
    const handle = timers.get(chatId);
    if (handle) {
        clearInterval(handle);
        timers.delete(chatId);
    }
    const section = zaoSection("nm");
    const existed = chatId in section;
    delete section[chatId];
    saveZaoStore();
    return existed;
}

function startLock(sock, chatId, name) {
    stopLock(chatId);
    zaoSection("nm")[chatId] = name;
    saveZaoStore();
    const handle = setInterval(async () => {
        try {
            const metadata = await sock.groupMetadata(chatId);
            if (metadata?.subject && metadata.subject !== name) {
                await sock.groupUpdateSubject(chatId, name);
            }
        } catch {}
    }, POLL_MS);
    if (typeof handle?.unref === "function") handle.unref();
    timers.set(chatId, handle);
}

let handler = async (m, { sock, args, usedPrefix }) => {
    const chatId = m.chat;
    if (!args?.length) {
        const lockedName = zaoSection("nm")[chatId];
        const active = timers.has(chatId);
        return m.reply(
            "🔒 حالة قفل الاسم (NM):\n" +
                `الحالة: ${active || lockedName ? "🟢 مفعل" : "🔴 معطل"}\n` +
                `الاسم المحمي: ${lockedName || "غير محدد"}\n` +
                `المجموعة: ${chatId}\n\n` +
                "الاستخدام:\n" +
                `${usedPrefix}nm تفعيل [الاسم] - تفعيل القفل\n` +
                `${usedPrefix}nm ايقاف - إيقاف القفل`
        );
    }

    const action = String(args[0]).toLowerCase();
    if (["تفعيل", "enable", "on"].includes(action)) {
        if (args.length < 2) {
            return m.reply(`❌ يرجى تحديد الاسم المراد قفله\nمثال: ${usedPrefix}nm تفعيل اسم_المجموعة`);
        }
        const groupName = args.slice(1).join(" ");
        startLock(sock, chatId, groupName);
        try {
            await sock.groupUpdateSubject(chatId, groupName);
        } catch {
            return m.reply("⚠️ تم حفظ القفل، لكن تعذّر تطبيق الاسم الآن.");
        }
        return m.reply(
            "✅ تم تفعيل قفل الاسم\n" +
                `📝 الاسم المحمي: ${groupName}\n` +
                `👥 المجموعة: ${chatId}\n` +
                "🔄 سيتم استعادة الاسم تلقائياً إذا تم تغييره"
        );
    }
    if (["ايقاف", "إيقاف", "stop", "off", "تعطيل"].includes(action)) {
        const wasEnabled = stopLock(chatId);
        return m.reply(wasEnabled ? "✅ تم إيقاف قفل الاسم" : "ℹ️ قفل الاسم كان معطلاً بالفعل");
    }
    return m.reply(
        `❌ إجراء غير معروف\nالاستخدام: ${usedPrefix}nm تفعيل [الاسم] / ${usedPrefix}nm ايقاف`
    );
};

handler.init = async () => {
    const sock = global.sock;
    if (!sock) return;
    for (const [chatId, name] of Object.entries(zaoSection("nm"))) {
        if (typeof name === "string" && name) startLock(sock, chatId, name);
    }
};

handler.cleanup = async () => {
    for (const handle of timers.values()) clearInterval(handle);
    timers.clear();
};

handler.help = ["nm تفعيل [الاسم] | nm ايقاف"];
handler.tags = ["group"];
handler.command = /^(nm|قفل_الاسم|اسم_المجموعة)$/iu;
handler.group = true;
handler.admin = true;

export default handler;
