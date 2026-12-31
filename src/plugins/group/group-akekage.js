/**
 * @file Copy source-group members into this group (ported from ZAO-PY commands/akekage.py)
 * @module plugins/group/akekage
 * @description Settings (source group + delay) persist in zao.json.
 * The bot must be a member of both groups and an admin here.
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const DEFAULT_DELAY = { minMs: 3000, maxMs: 3000, label: "3s" };
const state = { active: false, stop: false, threadID: null };

function parseDelayToken(token) {
    const match = /^(\d+(?:\.\d+)?)(ms|s)?$/.exec(String(token || "").trim().toLowerCase());
    if (!match) return null;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount < 0 || amount > 86400000) return null;
    const unit = match[2] || "s";
    return Math.round(unit === "ms" ? amount : amount * 1000);
}

function formatDelay(minMs, maxMs) {
    const fmt = (ms) => (ms % 1000 === 0 ? `${ms / 1000}s` : `${ms}ms`);
    return minMs === maxMs ? fmt(minMs) : `${fmt(minMs)}-${fmt(maxMs)}`;
}

function parseDelay(raw) {
    const text = String(raw || "").trim().toLowerCase().replace(/\s*-\s*/g, "-").split(/\s+/).join("-");
    if (!text) return null;
    const parts = text.split("-");
    if (parts.length === 1) {
        const ms = parseDelayToken(parts[0]);
        if (ms === null) return null;
        return { minMs: ms, maxMs: ms, label: formatDelay(ms, ms) };
    }
    if (parts.length === 2) {
        const low = parseDelayToken(parts[0]);
        const high = parseDelayToken(parts[1]);
        if (low === null || high === null) return null;
        const minMs = Math.min(low, high);
        const maxMs = Math.max(low, high);
        return { minMs, maxMs, label: formatDelay(minMs, maxMs) };
    }
    return null;
}

function delayConfig() {
    const raw = zaoSection("akekage").delay;
    if (raw && typeof raw === "object") {
        const low = Math.max(0, Number.parseInt(raw.minMs, 10) || 0);
        const high = Math.max(low, Number.parseInt(raw.maxMs, 10) || low);
        return { minMs: low, maxMs: high, label: formatDelay(low, high) };
    }
    if (typeof raw === "string") {
        const parsed = parseDelay(raw);
        if (parsed) return parsed;
    }
    return { ...DEFAULT_DELAY };
}

function pickDelay(cfg) {
    const low = cfg.minMs || 0;
    const high = cfg.maxMs || low;
    if (high <= low) return low;
    return low + Math.floor(Math.random() * (high - low + 1));
}

const stripDevice = (jid) => String(jid || "").split("@")[0].split(":")[0];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let handler = async (m, { sock, args, usedPrefix, groupMetadata }) => {
    const threadId = m.chat;
    const first = String(args?.[0] || "").toLowerCase();
    const section = zaoSection("akekage");

    if (["stop", "ايقاف", "وقف"].includes(first)) {
        if (!state.active || state.threadID !== threadId) {
            return m.reply("ℹ️ لا توجد عملية اكيكاجي قيد التشغيل.");
        }
        state.stop = true;
        return m.reply("⏹️ تم إيقاف عملية الاكيكاجي. ستتوقف بعد العضو الحالي.");
    }

    if (["delay", "وقت", "تاخير", "تأخير"].includes(first)) {
        const rawDelay = args.length > 1 ? args.slice(1).join(" ").trim() : "";
        if (!rawDelay) {
            const cur = delayConfig();
            return m.reply(
                `⏱️ تأخير الاكيكاجي الحالي: ${cur.label}\n` +
                    `الاستخدام: ${usedPrefix}akekage delay 3s  أو  ${usedPrefix}akekage delay 1s-3s`
            );
        }
        const parsed = parseDelay(rawDelay);
        if (!parsed) return m.reply("⚠️ صيغة تأخير غير صحيحة. أمثلة: 3s, 1500ms, 1s-3s, 500ms-2s");
        section.delay = parsed;
        if (!saveZaoStore()) return m.reply("❌ تعذّر حفظ الإعدادات.");
        return m.reply(`✅ تم ضبط تأخير الاكيكاجي: ${parsed.label}`);
    }

    const isConfig =
        first === "id" || /^\d+$/.test(first) || ["reset", "إعداد", "مسح"].includes(first);
    if (isConfig) {
        if (["reset", "مسح"].includes(first)) {
            delete section.sourceGroupId;
            if (!saveZaoStore()) return m.reply("❌ تعذّر حفظ الإعدادات.");
            return m.reply("✅ تم مسح مجموعة المصدر المحفوظة.");
        }
        const rawId = (first === "id" || first === "إعداد") && args[1] ? args[1] : first;
        const groupId = String(rawId || "").replace(/\D/g, "");
        if (!groupId) {
            return m.reply(`⚠️ الاستخدام: ${usedPrefix}akekage <groupID>  أو  ${usedPrefix}akekage id <groupID>`);
        }
        section.sourceGroupId = groupId.includes("@") ? groupId : `${groupId}@g.us`;
        if (!saveZaoStore()) return m.reply("❌ تعذّر حفظ الإعدادات.");
        return m.reply(
            `✅ تم ضبط مجموعة المصدر: ${groupId}\n` +
                `الآن اكتب ${usedPrefix}akekage داخل المجموعة الوجهة لنسخ الأعضاء.`
        );
    }

    if (state.active) {
        const where = state.threadID ? ` (المجموعة: ${state.threadID})` : "";
        return m.reply(
            `⚠️ هناك عملية اكيكاجي قيد التشغيل بالفعل${where}.\nاستخدم ${usedPrefix}akekage stop لإيقافها.`
        );
    }

    const sourceGroupId = String(section.sourceGroupId || "");
    if (!sourceGroupId) {
        return m.reply(`⚠️ لا توجد مجموعة مصدر محفوظة.\nاضبطها أولاً: ${usedPrefix}akekage <groupID>`);
    }
    if (sourceGroupId === threadId) {
        return m.reply("❌ مجموعة المصدر هي نفسها هذه المجموعة.");
    }

    await m.reply("🔍 جاري جلب أعضاء مجموعة المصدر...");
    let sourceInfo;
    try {
        sourceInfo = await sock.groupMetadata(sourceGroupId);
    } catch {
        return m.reply(`❌ تعذّر الوصول إلى مجموعة المصدر (${sourceGroupId}). تأكد أن البوت عضو فيها.`);
    }
    const targetInfo = groupMetadata || (await sock.groupMetadata(threadId).catch(() => null));
    const sourceMembers = (sourceInfo?.participants || []).map((p) => p.id).filter(Boolean);
    const existing = new Set((targetInfo?.participants || []).map((p) => stripDevice(p.id)));
    const botUser = stripDevice(sock.user?.id) || stripDevice(sock.user?.lid);
    const toAdd = sourceMembers.filter(
        (jid) => stripDevice(jid) !== botUser && !existing.has(stripDevice(jid))
    );
    if (!toAdd.length) {
        return m.reply("ℹ️ لا يوجد أعضاء جدد لإضافتهم (الجميع موجود هنا أو المصدر فارغ).");
    }

    const delayCfg = delayConfig();
    await m.reply(
        `📦 جاري إضافة ${toAdd.length} عضو من مجموعة المصدر ${sourceGroupId}...\n` +
            `⏱️ تأخير ${delayCfg.label} بين كل عضو.\n` +
            `استخدم ${usedPrefix}akekage stop للإيقاف.`
    );

    state.active = true;
    state.stop = false;
    state.threadID = threadId;
    void (async () => {
        let added = 0;
        let failed = 0;
        let stopped = false;
        try {
            for (let i = 0; i < toAdd.length; i++) {
                if (state.stop) {
                    stopped = true;
                    break;
                }
                try {
                    await sock.groupParticipantsUpdate(threadId, [toAdd[i]], "add");
                    added++;
                } catch {
                    failed++;
                }
                if (state.stop) {
                    stopped = true;
                    break;
                }
                if (i < toAdd.length - 1) await sleep(pickDelay(delayConfig()));
            }
        } finally {
            state.active = false;
            state.stop = false;
            state.threadID = null;
        }
        const summary =
            `${stopped ? "⏹️ تم إيقاف العملية." : "✅ تمت العملية."}\n` +
            `📥 أُضيف: ${added}\n` +
            (failed ? `⚠️ فشل: ${failed}\n` : "") +
            `📊 المصدر: ${sourceMembers.length} عضو`;
        try {
            await sock.sendMessage(threadId, { text: summary });
        } catch {}
    })();
};

handler.cleanup = async () => {
    state.stop = true;
};

handler.help = ["akekage <groupID> | akekage | akekage stop | akekage delay 1s-3s | akekage reset"];
handler.tags = ["group"];
handler.command = /^(akekage|alliance|اكيكاجي|اكيكاج|تحالف|package)$/iu;
handler.group = true;
handler.admin = true;

export default handler;
