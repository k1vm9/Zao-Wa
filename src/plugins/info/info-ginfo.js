/**
 * @file Group info box (ported from ZAO-PY commands/info.py, group branch)
 * @module plugins/info/ginfo
 * @description WhatsApp's `.info` already opens the menu, so the python
 * `info` command lives here as ginfo/boxinfo/threadinfo. For user info
 * use .stalk.
 */

let handler = async (m, { args, groupMetadata }) => {
    const firstArg = (args?.[0] || "").trim();
    if (firstArg && (/\d{5,}/.test(firstArg) || firstArg.startsWith("@"))) {
        return m.reply("ℹ️ لمعلومات مستخدم معين استخدم أمر .stalk");
    }
    const metadata = groupMetadata || {};
    const participants = metadata.participants || [];
    const admins = participants.filter((p) => p.admin).length;
    const name = String(metadata.subject || "محادثة خاصة").slice(0, 30);
    const sending = metadata.announce ? "للأدمن فقط" : "للجميع";
    const editing = metadata.restrict ? "للأدمن فقط" : "للجميع";
    return m.reply(
        "╔═══════════════════════════════╗\n" +
            "║  📋  معلومات الغروب           ║\n" +
            "╠═══════════════════════════════╣\n" +
            `║  📛 الاسم    : ${name}\n` +
            `║  🆔 ID       : ${m.chat}\n` +
            `║  👥 الأعضاء  : ${participants.length}\n` +
            `║  👑 الأدمن   : ${admins}\n` +
            `║  📢 الإرسال  : ${sending}\n` +
            `║  ✏️ التعديل  : ${editing}\n` +
            "╚═══════════════════════════════╝"
    );
};

handler.help = ["ginfo"];
handler.tags = ["info"];
handler.command = /^(ginfo|boxinfo|threadinfo|معلومات-الغروب)$/iu;
handler.group = true;

export default handler;
