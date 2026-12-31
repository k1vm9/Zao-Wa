/**
 * @file Magic 8-ball (ported from ZAO-PY commands/eightball.py)
 * @module plugins/games/8ball
 */

import { ANSWERS_8BALL, pick } from "#lib/zao-games-data.js";

let handler = async (m, { text }) => {
    const question = (text || "").trim();
    const answer = pick(ANSWERS_8BALL);
    if (question) {
        return m.reply(`🎱 سؤالك:\n${question}\n\n🔮 الإجابة:\n${answer}`);
    }
    return m.reply(`🎱 الكرة السحرية تقول:\n\n${answer}`);
};

handler.help = ["كرة8 [سؤالك]"];
handler.tags = ["games"];
handler.command = /^(كرة8|8ball)$/iu;

export default handler;
