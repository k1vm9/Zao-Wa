/**
 * @file Per-user local notes (adopted from Black-Mahura/DN notes)
 * @module plugins/tool/notes
 * @description Each sender keeps their own notes:
 *   .note <text>      add a note
 *   .notes            list your notes
 *   .delnote <id>     delete one of your notes
 * Stored in zao.json under the sender's JID.
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

const MAX_NOTES = 50;
const MAX_TEXT = 1000;

function notesFor(jid) {
    const all = zaoSection("notes");
    if (!Array.isArray(all[jid])) all[jid] = [];
    return all[jid];
}

let handler = async (m, { text, args, command, usedPrefix }) => {
    const jid = m.sender;
    const notes = notesFor(jid);

    if (command === "notes" || command === "ملاحظاتي") {
        if (!notes.length) return m.reply("📭 لا توجد ملاحظات محفوظة.");
        const lines = notes.map(
            (n, i) => `#${n.id} — ${new Date(n.ts).toLocaleString("sv-SE")}\n${n.text}`
        );
        return m.reply(`📝 ملاحظاتك (${notes.length}):\n\n${lines.join("\n\n")}`);
    }

    if (command === "delnote" || command === "حذف-ملاحظة") {
        const id = Number.parseInt(args?.[0] || "", 10);
        const index = notes.findIndex((n) => n.id === id);
        if (index < 0) return m.reply("❌ لم يتم العثور على الملاحظة.");
        notes.splice(index, 1);
        saveZaoStore();
        return m.reply(`🗑️ تم حذف الملاحظة #${id}.`);
    }

    const body = (text || "").trim();
    if (!body) {
        return m.reply(
            `📝 الاستخدام:\n${usedPrefix}note <النص>\n${usedPrefix}notes\n${usedPrefix}delnote <id>`
        );
    }
    if (body.length > MAX_TEXT) return m.reply(`❌ الملاحظة طويلة جداً (الحد ${MAX_TEXT} حرف).`);
    if (notes.length >= MAX_NOTES) return m.reply(`❌ وصلت للحد الأقصى (${MAX_NOTES} ملاحظات). احذف واحدة أولاً.`);

    const id = notes.length ? Math.max(...notes.map((n) => n.id)) + 1 : 1;
    notes.push({ id, text: body, ts: Date.now() });
    saveZaoStore();
    return m.reply(`✅ تم حفظ الملاحظة #${id}.`);
};

handler.help = ["note <النص>", "notes", "delnote <id>"];
handler.tags = ["tools"];
handler.command = /^(note|notes|delnote|ملاحظة|ملاحظاتي|حذف-ملاحظة)$/iu;

export default handler;
