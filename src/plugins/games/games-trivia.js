/**
 * @file True/false trivia, 5 questions (ported from ZAO-PY commands/trivia.py)
 * @module plugins/games/trivia
 */

import { QUESTIONS } from "#lib/zao-games-data.js";

const pending = new Map();
const TRUE_WORDS = new Set(["ص", "صواب", "صح", "true"]);
const FALSE_WORDS = new Set(["خ", "خطأ", "غلط", "false"]);
const TTL_MS = 300_000;

function shuffledSample(items, count) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, Math.min(count, copy.length));
}

function questionText(question, index, total) {
    return (
        `🧠 صواب أم خطأ؟\n━━━━━━━━━━━━━\nسؤال ${index + 1}/${total}:\n\n` +
        `"${question.q}"\n\n↩️ رد بـ ص (صواب) أو خ (خطأ)`
    );
}

let handler = async (m) => {
    const questions = shuffledSample(QUESTIONS, 5);
    if (!questions.length) return m.reply("❌ لا توجد أسئلة متاحة.");
    const sent = await m.reply(questionText(questions[0], 0, questions.length));
    pending.set(m.chat, {
        starter: m.sender,
        promptId: sent?.key?.id || "",
        questions,
        index: 0,
        score: 0,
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

    const raw = text.toLowerCase();
    const isTrue = TRUE_WORDS.has(raw);
    const isFalse = FALSE_WORDS.has(raw);
    if (!isTrue && !isFalse) {
        const sent = await m.reply("⚠️ الرجاء الرد بـ ص (صواب) أو خ (خطأ) فقط.");
        p.promptId = sent?.key?.id || p.promptId;
        return;
    }

    const current = p.questions[p.index];
    const correct = isTrue === Boolean(current.a);
    const newScore = p.score + (correct ? 1 : 0);
    const feedback = correct ? "✅ صحيح!" : `❌ خطأ! الجواب: ${current.a ? "صواب" : "خطأ"}`;
    const nextIndex = p.index + 1;

    if (nextIndex >= p.questions.length) {
        pending.delete(m.chat);
        const emoji = newScore >= 4 ? "🏆" : newScore >= 2 ? "👍" : "😅";
        return m.reply(
            `${feedback}\n\n${emoji} انتهت اللعبة!\nنتيجتك: ${newScore}/${p.questions.length}`
        );
    }

    const sent = await m.reply(
        `${feedback}\n\n${questionText(p.questions[nextIndex], nextIndex, p.questions.length)}`
    );
    p.promptId = sent?.key?.id || p.promptId;
    p.index = nextIndex;
    p.score = newScore;
    p.expires = Date.now() + TTL_MS;
};

handler.cleanup = async () => pending.clear();

handler.help = ["صواب_خطأ"];
handler.tags = ["games"];
handler.command = /^(صواب_خطأ|صح_خطأ|trivia|tf)$/iu;

export default handler;
