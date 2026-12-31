/**
 * @file Current weather lookup via Open-Meteo (ported from ZAO-PY commands/weather.py)
 * @module plugins/tool/weather
 */

const WMO = {
    0: "سماء صافية",
    1: "صحو غالباً",
    2: "غائم جزئياً",
    3: "غائم",
    45: "ضباب",
    48: "ضباب متجمد",
    51: "رذاذ خفيف",
    61: "مطر خفيف",
    63: "مطر متوسط",
    65: "مطر غزير",
    71: "ثلوج خفيفة",
    80: "زخات مطر",
    95: "عواصف رعدية",
};

let handler = async (m, { text, usedPrefix }) => {
    const city = (text || "").trim();
    if (!city) return m.reply(`🌤️ الاستخدام: ${usedPrefix}weather Oran`);
    try {
        const geoRes = await fetch(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=ar&format=json`,
            { signal: AbortSignal.timeout(15000) }
        );
        if (!geoRes.ok) throw new Error(`geo ${geoRes.status}`);
        const geo = await geoRes.json();
        const results = geo.results || [];
        if (!results.length) return m.reply("لم أجد هذه المدينة.");
        const place = results[0];

        const params = new URLSearchParams({
            latitude: String(place.latitude),
            longitude: String(place.longitude),
            current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
        });
        const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
            signal: AbortSignal.timeout(15000),
        });
        if (!weatherRes.ok) throw new Error(`forecast ${weatherRes.status}`);
        const current = (await weatherRes.json()).current || {};
        const code = current.weather_code !== undefined && current.weather_code !== null
            ? Number(current.weather_code)
            : -1;
        const val = (v) => (v === undefined || v === null ? "—" : v);
        return m.reply(
            `🌤️ الطقس في ${place.name || city}\n` +
                `الحالة: ${WMO[code] || "حالة جوية متغيرة"}\n` +
                `الحرارة: ${val(current.temperature_2m)}°C\n` +
                `المحسوسة: ${val(current.apparent_temperature)}°C\n` +
                `الرطوبة: ${val(current.relative_humidity_2m)}%\n` +
                `الرياح: ${val(current.wind_speed_10m)} كم/س`
        );
    } catch (error) {
        return m.reply(`❌ تعذر جلب الطقس: ${error.name || "Error"}`);
    }
};

handler.help = ["weather <مدينة>"];
handler.tags = ["tools"];
handler.command = /^(weather|meteo|طقس|الطقس)$/iu;

export default handler;
