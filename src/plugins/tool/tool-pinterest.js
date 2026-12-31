/**
 * @file Pinterest image search (ported from ZAO-PY commands/pinterest.py)
 * @module plugins/tool/pinterest
 * @description Searches via PINTEREST_API_URL (default: the same public
 * endpoint the python bot uses) and sends the first usable image.
 */

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const DEFAULT_API = "https://betadash-api-swordslush-production.up.railway.app/pinterest";

function imageUrl(value) {
    const url = String(value ?? "").trim();
    if (!url.startsWith("https://")) return "";
    if (!/\.(?:jpe?g|png|webp)(?:\?|$)/i.test(url)) return "";
    return url;
}

async function fetchBuffer(url, maxBytes, timeoutMs) {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`fetch ${res.status}`);
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > maxBytes) throw new Error("too large");
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) throw new Error("too large");
    return { buf, contentType: res.headers.get("content-type") || "image/jpeg" };
}

let handler = async (m, { sock, text, usedPrefix }) => {
    const query = (text || "").trim();
    if (!query) return m.reply(`🖼️ الاستخدام: ${usedPrefix}pin <كلمات البحث>`);
    const apiUrl = (process.env.PINTEREST_API_URL || DEFAULT_API).trim();
    try {
        const endpoint = new URL(apiUrl);
        endpoint.searchParams.set("search", query);
        endpoint.searchParams.set("count", "8");
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(18000) });
        if (!res.ok) throw new Error(`api ${res.status}`);
        const payload = await res.json();
        const items = Array.isArray(payload?.data) ? payload.data : [];
        const urls = [];
        for (const item of items) {
            const url = imageUrl(typeof item === "string" ? item : item?.url);
            if (url && !urls.includes(url)) urls.push(url);
        }
        if (!urls.length) return m.reply("لم أعثر على صور قابلة للإرسال لهذه الكلمات.");
        let chosen = null;
        for (const url of urls.slice(0, 8)) {
            try {
                chosen = await fetchBuffer(url, MAX_IMAGE_BYTES, 12000);
                break;
            } catch {
                chosen = null;
            }
        }
        if (!chosen) throw new Error("No usable image");
        return sock.sendMessage(
            m.chat,
            { image: chosen.buf, caption: `🖼️ نتيجة بحث: ${query.slice(0, 120)}` },
            { quoted: m }
        );
    } catch (error) {
        return m.reply(`❌ تعذر جلب الصورة: ${error.name || "Error"}`);
    }
};

handler.help = ["pin <كلمات البحث>"];
handler.tags = ["tools"];
handler.command = /^(pinterest|pin|pint|صور)$/iu;

export default handler;
