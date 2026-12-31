/**
 * @file Greeting command (ported from ZAO-PY commands/greet.py)
 * @module plugins/info/greet
 */

const DECORATED_NAME = "⌗ ∝ 𝐙͋'𝖆⃪̷͟𝛔͓𝖋̶𝐚̸̷̶̝ƞ͟ິ'͓↴ 🪙";

let handler = async (m, { usedPrefix }) => {
    return m.reply(
        `👋 أهلاً بك!\n` +
            `أنا ${DECORATED_NAME}، بوت واتساب.\n` +
            `اكتب ${usedPrefix}help لعرض الأوامر المتاحة.`
    );
};

handler.help = ["greet"];
handler.tags = ["info"];
handler.command = /^(greet|hello|hi|مرحبا|سلام)$/iu;

export default handler;
