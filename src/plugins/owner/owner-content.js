/**
 * @file Send a text file's contents in parts (ported from ZAO-PY commands/content.py)
 * @module plugins/owner/content
 * @description Owner-only. Reads a UTF-8 text file (absolute path, or
 * relative to the project root) and sends it split into chunks.
 */

import { closeSync, openSync, readSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

const MAX_READ_BYTES = 512 * 1024;
const PART_CHARS = 3500;

const ERRORS = {
    not_found: "❌ الملف غير موجود.",
    not_a_file: "❌ المسار ليس ملفاً.",
    unreadable: "❌ تعذر قراءة الملف (تحقق من الصلاحيات).",
    binary: "❌ الملف ثنائي (binary) ولا يمكن إرساله كنص.",
};

let handler = async (m, { text, usedPrefix }) => {
    let rawPath = (text || "").trim();
    if (rawPath.length >= 2 && rawPath[0] === rawPath.at(-1) && ["\"", "'"].includes(rawPath[0])) {
        rawPath = rawPath.slice(1, -1).trim();
    }
    if (!rawPath) return m.reply(`⚠️ الاستخدام: ${usedPrefix}content <path>`);

    const filePath = isAbsolute(rawPath) ? rawPath : resolve(process.cwd(), rawPath);
    let stats;
    try {
        stats = statSync(filePath);
    } catch {
        return m.reply(ERRORS.not_found);
    }
    if (!stats.isFile()) return m.reply(ERRORS.not_a_file);

    let buffer;
    let fd;
    try {
        fd = openSync(filePath, "r");
        buffer = Buffer.alloc(Math.min(stats.size, MAX_READ_BYTES));
        readSync(fd, buffer, 0, buffer.length, 0);
    } catch {
        return m.reply(ERRORS.unreadable);
    } finally {
        if (fd !== undefined) {
            try {
                closeSync(fd);
            } catch {}
        }
    }

    if (buffer.includes(0)) return m.reply(ERRORS.binary);
    const content = buffer.toString("utf8");
    const truncated = stats.size > MAX_READ_BYTES;
    if (!content) return m.reply(`📄 ${rawPath}\n(فارغ)`);

    const parts = [];
    for (let i = 0; i < content.length; i += PART_CHARS) {
        parts.push(content.slice(i, i + PART_CHARS));
    }
    for (let i = 0; i < parts.length; i++) {
        let header = `📄 ${rawPath} (${i + 1}/${parts.length})`;
        if (i === parts.length - 1 && truncated) {
            header += `\n… (تم إرسال ${content.length} حرفاً — حجم الملف ${stats.size} بايت)`;
        }
        await m.reply(`${header}\n${parts[i]}`);
    }
};

handler.help = ["content <path>"];
handler.tags = ["owner"];
handler.command = /^(content|cat|محتوى)$/iu;
handler.owner = true;

export default handler;
