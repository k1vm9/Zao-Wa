/**
 * @file Make the bot leave the current group (ported from ZAO-PY commands/out.py)
 * @module plugins/group/out
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let handler = async (m, { sock }) => {
    try {
        await m.reply(
            "╔══════════════════════════╗\n" +
                "║  👋 وداعاً يا أصدقاء!  ║\n" +
                "║  البوت مغادر الآن...    ║\n" +
                "╚══════════════════════════╝"
        );
    } catch {}
    await sleep(1500);
    try {
        await sock.groupLeave(m.chat);
    } catch {
        try {
            await m.reply(
                "╔══════════════════════════╗\n" +
                    "║  ❌ فشل الخروج          ║\n" +
                    "╠══════════════════════════╣\n" +
                    "║  حاول مرة أخرى لاحقاً   ║\n" +
                    "╚══════════════════════════╝"
            );
        } catch {}
    }
};

handler.help = ["out"];
handler.tags = ["group"];
handler.command = /^(out|leave|اخرج|غادر)$/iu;
handler.group = true;
handler.admin = true;

export default handler;
