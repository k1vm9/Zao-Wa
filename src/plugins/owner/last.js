import { isSameWhatsAppUser } from "#core/resolve-target.js";

const PAGE_SIZE = 30;
const SUPPORTED_CHAT_TYPES = new Set([
    "g.us",
    "s.whatsapp.net",
    "c.us",
    "lid",
    "hosted",
    "hosted.lid",
    "newsletter",
]);

const toTimestampNumber = (value) => {
    try {
        const numeric =
            typeof value?.toNumber === "function"
                ? value.toNumber()
                : Number(value);
        return Number.isFinite(numeric) ? numeric : 0;
    } catch {
        return 0;
    }
};

const getChats = (sock) => {
    let source = [];
    try {
        source = sock.getChats?.() || [];
    } catch {
        return [];
    }
    if (!Array.isArray(source)) return [];

    const unique = new Map();
    for (const chat of source) {
        if (typeof chat?.id !== "string") continue;
        const id = sock.decodeJid?.(chat.id) || chat.id;
        const server = id.slice(id.lastIndexOf("@") + 1).toLowerCase();
        if (!id.includes("@") || !SUPPORTED_CHAT_TYPES.has(server)) continue;
        const previous = unique.get(id);
        unique.set(id, previous ? { ...previous, ...chat, id } : { ...chat, id });
    }

    return [...unique.values()].sort(
        (a, b) =>
            toTimestampNumber(b.conversationTimestamp) -
                toTimestampNumber(a.conversationTimestamp) ||
            a.id.localeCompare(b.id)
    );
};

const cleanLabel = (value) =>
    String(value || "")
        .replace(/[\r\n\t]+/gu, " ")
        .replace(/\s{2,}/gu, " ")
        .trim()
        .slice(0, 120);

const getChatLabel = (chat, index) => {
    const id = chat.id;
    const server = id.slice(id.lastIndexOf("@") + 1).toLowerCase();
    const name = cleanLabel(
        chat.subject || chat.name || chat.notify || chat.verifiedName
    );

    if (server === "g.us") {
        return `${index}. ${name || "مجموعة"} — مجموعة`;
    }
    if (server === "newsletter") {
        return `${index}. ${name || "قناة"} — قناة`;
    }
    if (name) return `${index}. ${name} — محادثة خاصة`;

    const user = id.slice(0, id.lastIndexOf("@")).split(":", 1)[0];
    const digits = user.replace(/\D/gu, "");
    if (digits) return `${index}. +${digits} — محادثة خاصة`;
    return `${index}. محادثة خاصة — معرّف ${user || "غير متاح"}`;
};

const getAllowedUsers = () =>
    String(Bun.env.LAST_COMMAND_ALLOWED_USERS || "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => {
            if (value.includes("@")) return value;
            const digits = value.replace(/\D/g, "");
            return digits ? `${digits}@s.whatsapp.net` : "";
        })
        .filter(Boolean);

const canUseLast = async (sock, m, isOwner) => {
    if (isOwner) return true;
    const sender = m.sender || m.key?.participant;
    if (!sender) return false;

    for (const allowedUser of getAllowedUsers()) {
        if (await isSameWhatsAppUser(sock, sender, allowedUser)) return true;
    }
    return false;
};

const handler = async (m, { sock, isOwner, usedPrefix = "." }) => {
    if (m.isGroup || !(await canUseLast(sock, m, isOwner))) return;

    const raw = String(m.text || "")
        .trim()
        .replace(/^[/.!]\s*/u, "");
    const match = raw.match(/^(?:last|لاست)(?:\s+(\d+))?$/iu);
    if (!match) return;

    const page = match[1] ? Number(match[1]) : 1;
    if (!Number.isSafeInteger(page) || page < 1) {
        return m.reply(`استخدم رقم صفحة صحيحًا. مثال: ${usedPrefix}last 2`);
    }

    const chats = getChats(sock);
    if (!chats.length) {
        return m.reply(
            "لم تُحمّل محادثات واتساب بعد. انتظر مزامنة الحساب ثم أعد المحاولة."
        );
    }

    const pageCount = Math.ceil(chats.length / PAGE_SIZE);
    if (page > pageCount) {
        return m.reply(`رقم الصفحة غير موجود. الصفحات المتاحة: 1 إلى ${pageCount}.`);
    }

    const start = (page - 1) * PAGE_SIZE;
    const lines = chats
        .slice(start, start + PAGE_SIZE)
        .map((chat, index) => getChatLabel(chat, start + index + 1));
    const output = [
        `محادثات حساب البوت: ${chats.length} — صفحة ${page}/${pageCount}`,
        ...lines,
    ];
    if (page < pageCount) {
        output.push("", `للمتابعة: ${usedPrefix}last ${page + 1}`);
    }

    const sync = sock.getChatSyncStatus?.();
    if (sync?.started && !sync.complete) {
        output.push("", "تنبيه: مزامنة سجل المحادثات ما زالت جارية؛ أعد الأمر بعد اكتمالها.");
    }

    return m.reply(output.join("\n"));
};

handler.help = ["last", "لاست", "last <رقم الصفحة>"];
handler.tags = ["owner"];
handler.owner = false;
handler.silentUnauthorized = true;
handler.customPrefix = /^[/.!]?\s*(?:last|لاست)(?=\s|$)/iu;
handler.command = /(?:)/i;

export default handler;
