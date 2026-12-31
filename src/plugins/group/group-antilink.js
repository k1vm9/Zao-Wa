/**
 * @file Anti-link group protection (adopted from Black-Mahura/DN)
 * @module plugins/group/antilink
 * @description When enabled for a group, deletes messages containing
 * WhatsApp group invite links from non-admin, non-owner senders.
 * Per-group toggle persists in zao.json.
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const LINK_RE = /chat\.whatsapp\.com\/[A-Za-z0-9]+/i;
const metadataCache = new Map();
const CACHE_TTL_MS = 60_000;

function isEnabled(chatId) {
    return zaoSection("antilink")[chatId] === true;
}

async function getMetadata(sock, chatId, groupMetadata) {
    const cached = metadataCache.get(chatId);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.metadata;
    const metadata = groupMetadata || (await sock.groupMetadata(chatId).catch(() => null));
    if (metadata) metadataCache.set(chatId, { metadata, at: Date.now() });
    return metadata;
}

let handler = async (m, { sock, args, usedPrefix, isAdmin, isOwner }) => {
    const chatId = m.chat;
    const section = zaoSection("antilink");
    const sub = String(args?.[0] || "").toLowerCase();

    if (["on", "enable", "تفعيل"].includes(sub)) {
        section[chatId] = true;
        saveZaoStore();
        return m.reply("🔗 تم تفعيل منع روابط المجموعات في هذا الغروب.");
    }
    if (["off", "disable", "ايقاف", "إيقاف"].includes(sub)) {
        delete section[chatId];
        saveZaoStore();
        return m.reply("🔓 تم إيقاف منع روابط المجموعات في هذا الغروب.");
    }
    if (["status", "حالة", ""].includes(sub)) {
        return m.reply(
            `🔗 منع الروابط: ${isEnabled(chatId) ? "🟢 مفعّل" : "⚪ معطّل"}\n` +
                `الاستخدام: ${usedPrefix}antilink on | off`
        );
    }
    return m.reply(`الاستخدام: ${usedPrefix}antilink on | off | status`);
};

handler.all = async function (m) {
    if (!m.isGroup || m.fromMe || !isEnabled(m.chat)) return;
    const text = m.text || "";
    if (!LINK_RE.test(text)) return;
    const sock = this;
    try {
        const metadata = await getMetadata(sock, m.chat, null);
        const participants = metadata?.participants || [];
        const senderUser = String(m.sender || "").split("@")[0].split(":")[0];
        const participant = participants.find(
            (p) => String(p.id || "").split("@")[0].split(":")[0] === senderUser
        );
        if (participant?.admin) return;
        await sock.sendMessage(m.chat, { delete: m.key });
    } catch {}
};

handler.cleanup = async () => metadataCache.clear();

handler.help = ["antilink on | off | status"];
handler.tags = ["group"];
handler.command = /^(antilink|antilinkgroup|منع-الروابط)$/iu;
handler.group = true;
handler.admin = true;

export default handler;
