/**
 * @file Public-command lock (ported from ZAO-PY commands/lock.py)
 * @module plugins/owner/lock
 * @description When ON, non-admin/non-owner command use is blocked in
 * handler.js (global.__zaoPublicLock). State persists in zao.json.
 * Sensitive commands keep their own role checks regardless.
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const ON_WORDS = new Set(["on", "enable", "admin", "قفل", "تفعيل"]);
const OFF_WORDS = new Set(["off", "open", "public", "فتح", "عام", "تعطيل"]);
const STATUS_WORDS = new Set(["", "status", "حالة", "الحالة"]);

let handler = async (m, { args, usedPrefix }) => {
    const action = String(args?.[0] || "").trim().toLowerCase();
    if (STATUS_WORDS.has(action)) {
        const state = Boolean(global.__zaoPublicLock);
        return m.reply(
            "🔐 وضع الأوامر العامة: " +
                (state ? "🔒 مقفول للأدمن فقط" : "🔓 مفتوح للجميع") +
                "\nالأوامر الحساسة تبقى محمية بصلاحياتها دائماً."
        );
    }
    if (!ON_WORDS.has(action) && !OFF_WORDS.has(action)) {
        return m.reply(`الاستخدام: ${usedPrefix}lock on | off | status`);
    }
    const enabled = ON_WORDS.has(action);
    const section = zaoSection("lock");
    section.enabled = enabled;
    if (!saveZaoStore()) {
        return m.reply("❌ لم يتغير القفل. تعذّر حفظ الإعدادات.");
    }
    global.__zaoPublicLock = enabled;
    return m.reply(
        enabled ? "🔒 تم قفل الأوامر العامة للأدمن فقط." : "🔓 تم فتح الأوامر العامة للجميع."
    );
};

handler.init = async () => {
    global.__zaoPublicLock = Boolean(zaoSection("lock").enabled);
};

handler.help = ["lock on | off | status"];
handler.tags = ["owner"];
handler.command = /^(lock|اقفال|قفل|public)$/iu;
handler.admin = true;

export default handler;
