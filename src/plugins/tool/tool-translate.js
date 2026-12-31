/**
 * @file Translate short text via MyMemory (ported from ZAO-PY commands/translate.py)
 * @module plugins/tool/translate
 */

const LANGS = new Set(["ar", "en", "fr", "es", "de", "tr", "it", "pt", "ru", "ja", "zh", "ko"]);

let handler = async (m, { text, usedPrefix }) => {
    const raw = (text || "").trim();
    let source = raw;
    let target = "ar";
    const arrow = raw.lastIndexOf("->");
    if (arrow >= 0) {
        source = raw.slice(0, arrow).trim();
        target = raw.slice(arrow + 2).trim().toLowerCase();
    }
    if (!source) return m.reply(`الاستخدام: ${usedPrefix}translate hello -> ar`);
    if (!LANGS.has(target) || source.length > 450) {
        return m.reply("لغة غير مدعومة أو النص أطول من 450 حرفاً.");
    }
    try {
        const params = new URLSearchParams({ q: source, langpair: `autodetect|${target}` });
        const res = await fetch(`https://api.mymemory.translated.net/get?${params}`, {
            signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`translate ${res.status}`);
        const translated = (await res.json())?.responseData?.translatedText;
        if (!translated) throw new Error("لا توجد ترجمة");
        return m.reply(`🌐 الترجمة إلى ${target}:\n${translated}`);
    } catch (error) {
        return m.reply(`❌ فشلت الترجمة: ${error.name || "Error"}`);
    }
};

handler.help = ["translate <النص> -> <اللغة>"];
handler.tags = ["tools"];
handler.command = /^(translate|trans|ترجم|ترجمة)$/iu;

export default handler;
