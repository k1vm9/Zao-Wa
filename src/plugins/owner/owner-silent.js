/**
 * @file Silent mode (ported from ZAO-PY commands/silent.py)
 * @module plugins/owner/silent
 * @description While ON (global.__zaoSilent), handler.js suppresses replies
 * to non-owner commands — commands still run, nothing is sent to the chat.
 * The engine also honors this flag (suppressed sends do not count/leave).
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

function persist(enabled) {
    zaoSection("silent").enabled = enabled;
    saveZaoStore();
    global.__zaoSilent = enabled;
}

let handler = async (m, { args }) => {
    const arg = String(args?.[0] || "").trim().toLowerCase();
    const currentlyOn = Boolean(global.__zaoSilent);

    const enable = async () => {
        await m.reply("🔇 وضع الصمت مُفعَّل. لن يرسل البوت ردود الأوامر حتى يتم إيقافه.");
        persist(true);
    };
    const disable = async () => {
        persist(false);
        await m.reply("🔊 وضع الصمت مُوقَف. البوت يعمل بشكل طبيعي الآن.");
    };

    if (["on", "تفعيل", "1"].includes(arg)) {
        if (currentlyOn) return m.reply("⚠️ وضع الصمت مفعّل بالفعل.");
        return enable();
    }
    if (["off", "إيقاف", "ايقاف", "0"].includes(arg)) {
        if (!currentlyOn) return m.reply("⚠️ وضع الصمت غير مفعّل أصلاً.");
        return disable();
    }
    if (arg) return m.reply("استخدم on أو off.");
    return currentlyOn ? disable() : enable();
};

handler.init = async () => {
    global.__zaoSilent = Boolean(zaoSection("silent").enabled);
};

handler.help = ["صامت [on/off]"];
handler.tags = ["owner"];
handler.command = /^(صامت|silent|silentmode|وضع_صامت|كتم)$/iu;
handler.admin = true;

export default handler;
