/**
 * @file Member-count compensation with backup accounts (adapted from ZAO-PY commands/addlock.py)
 * @module plugins/group/addlock
 * @description WhatsApp adaptation: polls group membership; when members
 * leave/are kicked, adds available backup numbers to compensate.
 * Config persists in zao.json. Bot must be group admin.
 *
 *   .addlock <phone> [phone...]   add backup accounts + enable
 *   .addlock on|off|status|list|clear
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const POLL_MS = 30_000;
const timers = new Map();
const stripDevice = (jid) => String(jid || "").split("@")[0].split(":")[0];

function section() {
    return zaoSection("addlock");
}

function startPoller(sock, chatId) {
    if (timers.has(chatId)) return;
    const tick = async () => {
        const group = section()[chatId];
        if (!group?.enabled) return;
        let metadata;
        try {
            metadata = await sock.groupMetadata(chatId);
        } catch {
            return;
        }
        const currentIds = new Set((metadata.participants || []).map((p) => stripDevice(p.id)));
        const lastIds = new Set((group.lastIds || []).map(stripDevice));
        if (!lastIds.size) {
            group.lastIds = [...currentIds];
            saveZaoStore();
            return;
        }
        const departed = [...lastIds].filter((id) => !currentIds.has(id));
        if (departed.length) group.queue = (group.queue || 0) + departed.length;
        group.lastIds = [...currentIds];

        while ((group.queue || 0) > 0) {
            const available = (group.backups || []).filter(
                (jid) => !currentIds.has(stripDevice(jid))
            );
            if (!available.length) break;
            const candidate = available[0];
            try {
                await sock.groupParticipantsUpdate(chatId, [candidate], "add");
                group.queue--;
                group.lastSuccessAt = Date.now();
                currentIds.add(stripDevice(candidate));
            } catch {
                break;
            }
        }
        saveZaoStore();
    };
    const handle = setInterval(() => void tick(), POLL_MS);
    if (typeof handle?.unref === "function") handle.unref();
    timers.set(chatId, handle);
    void tick();
}

function stopPoller(chatId) {
    const handle = timers.get(chatId);
    if (handle) {
        clearInterval(handle);
        timers.delete(chatId);
    }
}

let handler = async (m, { sock, args, usedPrefix, groupMetadata }) => {
    const chatId = m.chat;
    const store = section();
    const sub = String(args?.[0] || "").toLowerCase();

    if (sub === "on" || sub === "تفعيل") {
        const group = store[chatId];
        if (!group) return m.reply("❌ لا توجد إعدادات AddLock لهذه المجموعة.");
        group.enabled = true;
        const ids = (groupMetadata?.participants || []).map((p) => stripDevice(p.id));
        if (ids.length) group.lastIds = ids;
        saveZaoStore();
        startPoller(sock, chatId);
        return m.reply(
            (group.queue || 0) > 0
                ? `✅ تم تفعيل AddLock — يوجد ${group.queue} تعويض معلّق.`
                : "✅ تم تفعيل AddLock — سيعوض عند مغادرة/طرد عضو."
        );
    }

    if (sub === "off" || sub === "ايقاف" || sub === "إيقاف") {
        const group = store[chatId];
        if (group) group.enabled = false;
        saveZaoStore();
        stopPoller(chatId);
        return m.reply("🔓 تم إيقاف AddLock لهذه المجموعة.");
    }

    if (sub === "status" || sub === "حالة") {
        const group = store[chatId];
        if (!group) return m.reply("⏹ AddLock غير مجهز لهذه المجموعة.");
        const currentIds = new Set((groupMetadata?.participants || []).map((p) => stripDevice(p.id)));
        const available = (group.backups || []).filter((jid) => !currentIds.has(stripDevice(jid))).length;
        const last = group.lastSuccessAt ? new Date(group.lastSuccessAt).toLocaleString() : "لا يوجد";
        return m.reply(
            "🔒 AddLock\n" +
                `الحالة: ${group.enabled ? "✅ مفعّل" : "⏹ موقوف"}\n` +
                `الحسابات في القائمة: ${(group.backups || []).length}\n` +
                `الحسابات المتاحة: ${available}\n` +
                `تعويضات معلّقة: ${group.queue || 0}\n` +
                `آخر إضافة ناجحة: ${last}`
        );
    }

    if (sub === "list" || sub === "قائمة") {
        const entries = Object.entries(store);
        if (!entries.length) return m.reply("📋 لا توجد مجموعات محفوظة في AddLock.");
        const lines = ["📋 AddLock"];
        for (const [tid, group] of entries) {
            lines.push(`${group.enabled ? "✅" : "⏹"} ${tid} | حسابات القائمة: ${(group.backups || []).length}`);
        }
        return m.reply(lines.join("\n"));
    }

    if (sub === "clear" || sub === "مسح") {
        delete store[chatId];
        saveZaoStore();
        stopPoller(chatId);
        return m.reply("✅ تم مسح إعدادات AddLock لهذه المجموعة.");
    }

    if (!args?.length) {
        return m.reply(`❌ أرسل رقم هاتف حساب احتياطي.\nمثال:\n${usedPrefix}addlock 201012345678`);
    }

    const valid = [];
    let failed = 0;
    for (const raw of args) {
        const digits = String(raw).replace(/\D/g, "");
        if (digits.length < 7 || digits.length > 15) {
            failed++;
            continue;
        }
        const jid = `${digits}@s.whatsapp.net`;
        try {
            const info = await sock.onWhatsApp(jid);
            const exists = Array.isArray(info) ? info[0]?.exists : info?.exists;
            if (exists) valid.push(jid);
            else failed++;
        } catch {
            failed++;
        }
    }
    if (!valid.length) {
        return m.reply(
            `❌ لم يتم العثور على رقم صالح على واتساب.\nمثال:\n${usedPrefix}addlock 201012345678`
        );
    }

    const group = store[chatId] || { backups: [], queue: 0, lastIds: [] };
    const merged = new Set([...(group.backups || []).map(stripDevice), ...valid.map(stripDevice)]);
    group.backups = [...merged].map((d) => `${d}@s.whatsapp.net`);
    group.enabled = true;
    group.lastIds = (groupMetadata?.participants || []).map((p) => stripDevice(p.id));
    store[chatId] = group;
    saveZaoStore();
    startPoller(sock, chatId);
    return m.reply(
        "✅ تم تجهيز وتفعيل AddLock مباشرة\n" +
            `📌 المجموعة: ${chatId}\n` +
            `👤 الحسابات المحفوظة: ${group.backups.length}` +
            (failed ? `\n⚠️ تعذر حل ${failed} رقم/معرف، ولم يتم حذف الحسابات القديمة.` : "")
    );
};

handler.init = async () => {
    const sock = global.sock;
    if (!sock) return;
    for (const [chatId, group] of Object.entries(section())) {
        if (group?.enabled) startPoller(sock, chatId);
    }
};

handler.cleanup = async () => {
    for (const chatId of [...timers.keys()]) stopPoller(chatId);
};

handler.help = ["addlock <رقم>... | addlock on/off/status/list/clear"];
handler.tags = ["group"];
handler.command = /^(addlock|memberlock|قفل-الأعضاء)$/iu;
handler.group = true;
handler.admin = true;

export default handler;
