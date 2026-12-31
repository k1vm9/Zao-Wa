/**
 * @file Flags guessing game (ported from ZAO-PY commands/flags.py)
 * @module plugins/games/flags
 * @description Bot sends a flag emoji; the starter replies with the country
 * name (quoted reply preferred, any plain reply from the starter works
 * while the round is pending — mirrors the python single-fresh fallback).
 */

import { FLAGS, normalizeAnswer, pick } from "#lib/zao-games-data.js";

const pending = new Map();
const GIVE_UP = new Set(["استسلام", "استسلم", "give up", "skip"].map(normalizeAnswer));
const TTL_MS = 120_000;

function promptText(round) {
    return (
        `🌍 لعبة الأعلام\n━━━━━━━━━━━━━\n${round.flag}\n━━━━━━━━━━━━━\n` +
        "↩️ رد باسم الدولة (عربي/فرنسي/انجليزي)\n💡 اكتب: استسلام — للتخلي"
    );
}

let handler = async (m) => {
    const round = pick(FLAGS);
    const sent = await m.reply(promptText(round));
    pending.set(m.chat, {
        starter: m.sender,
        promptId: sent?.key?.id || "",
        answers: round.names,
        flag: round.flag,
        tries: 0,
        expires: Date.now() + TTL_MS,
    });
};

handler.all = async function (m) {
    const p = pending.get(m.chat);
    if (!p) return;
    if (Date.now() > p.expires) {
        pending.delete(m.chat);
        return;
    }
    if (m.sender !== p.starter) return;
    if (m.key?.id && p.promptId && m.key.id === p.promptId) return;
    const text = (m.text || "").trim();
    if (!text || /^[/.!]/.test(text)) return;
    const quotedId = m.message?.extendedTextMessage?.contextInfo?.stanzaId;
    if (quotedId && p.promptId && quotedId !== p.promptId) return;

    const guess = normalizeAnswer(text);
    if (!guess) {
        const sent = await m.reply("أرسل اسم الدولة أو اكتب استسلام.");
        p.promptId = sent?.key?.id || p.promptId;
        return;
    }
    if (GIVE_UP.has(guess)) {
        pending.delete(m.chat);
        return m.reply(`🏳️ خلاص استسلمت.\nالعلم ${p.flag} كان: ${p.answers[0]}`);
    }
    if (p.answers.some((name) => normalizeAnswer(name) === guess)) {
        pending.delete(m.chat);
        return m.reply(`✅ صح! ${p.flag} هو ${p.answers[0]} 🎉`);
    }
    p.tries += 1;
    if (p.tries >= 3) {
        pending.delete(m.chat);
        return m.reply(`❌ خلاص! 3 محاولات راحوا.\nالجواب: ${p.answers[0]} ${p.flag}`);
    }
    const sent = await m.reply(`❌ خطأ. حاول مرة أخرى (${p.tries}/3)\n${p.flag}`);
    p.promptId = sent?.key?.id || p.promptId;
    p.expires = Date.now() + TTL_MS;
};

handler.cleanup = async () => pending.clear();

handler.help = ["اعلام"];
handler.tags = ["games"];
handler.command = /^(اعلام|flags)$/iu;

export default handler;
