/**
 * @file AI image generation (ported from ZAO-PY commands/imagegen.py)
 * @module plugins/tool/imagegen
 * @description Uses IMAGEGEN_API_URL ({prompt} placeholder) when set,
 * otherwise Pollinations. Same content filter as the python bot.
 */

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const BLOCKED_TERMS = [
    "explicit nude",
    "fully nude",
    "porn",
    "hentai",
    "sexual act",
    "عاري تماماً",
    "إباحي",
    "ممارسة جنسية",
    "محتوى جنسي صريح",
];

let handler = async (m, { sock, text, usedPrefix }) => {
    const prompt = (text || "").trim();
    if (!prompt) return m.reply(`🎨 الاستخدام: ${usedPrefix}imagegen <وصف الصورة>`);
    if (prompt.length > 700) return m.reply("الوصف طويل جداً؛ اختصره إلى 700 حرف.");
    const folded = prompt.toLowerCase();
    if (BLOCKED_TERMS.some((term) => folded.includes(term))) {
        return m.reply("لا أستطيع إنشاء صور ذات محتوى جنسي صريح.");
    }
    const customUrl = (process.env.IMAGEGEN_API_URL || "").trim();
    const url = customUrl
        ? customUrl.replace("{prompt}", encodeURIComponent(prompt))
        : `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true`;
    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
        if (!res.ok) throw new Error(`provider ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > MAX_IMAGE_BYTES) throw new Error("too large");
        return sock.sendMessage(
            m.chat,
            {
                image: buf,
                caption: `🎨 zao AI\n${prompt.slice(0, 250)}`,
            },
            { quoted: m }
        );
    } catch (error) {
        return m.reply(`❌ تعذر توليد الصورة: ${error.name || "Error"}. تحقق من مزود الصور.`);
    }
};

handler.help = ["imagegen <وصف الصورة>"];
handler.tags = ["ai"];
handler.command = /^(imagegen|imggen|wgen|توليد)$/iu;

export default handler;
