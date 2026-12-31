/**
 * @file Automated-message engine ported from ZAO-PY (zao_engine/auto_engine.py)
 * @module lib/zao-engine
 * @description Per-chat auto sender: sends immediately, pauses after a
 * consecutive limit without a human reply, reports to admins after
 * 10 minutes of silence, then sends a finale and leaves groups after
 * 16 minutes of silence. State persists via zao-store.
 */

import { saveZaoStore, zaoSection } from "#lib/zao-store.js";

export const ENGINE_MAX_CONSECUTIVE = 1;
export const ENGINE_SILENCE_MS = 16 * 60 * 1000;
export const TEN_MINUTE_REPORT_MS = 10 * 60 * 1000;
export const ENGINE_MAX_SEND_FAILURES = 5;
const MAX_CONSECUTIVE_LIMIT = 10;
export const MIN_INTERVAL_MS = 5 * 1000;
export const MAX_INTERVAL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANDOM_MIN_MS = 20 * 1000;
const DEFAULT_RANDOM_MAX_MS = 9 * 60 * 1000;
const FINALE_RETRY_MS = 60_000;
const FINALE_LEAVE_DELAY_MS = 1500;

const ON_WORDS = new Set(["on", "start", "تفعيل", "تشغيل", "enable"]);
const OFF_WORDS = new Set(["off", "stop", "تعطيل", "ايقاف", "إيقاف", "disable"]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function parseDurationMs(token) {
    const match = /^(\d+)([smh])$/.exec(String(token ?? "").trim());
    if (!match || match[1].length > 10) return null;
    const value = Number(match[1]);
    const ms = value * (match[2] === "m" ? 60000 : match[2] === "h" ? 3600000 : 1000);
    if (ms <= 0 || ms > 2147483647) return null;
    return ms;
}

function parseRawFlags(text) {
    const flags = {};
    const pattern = /(?:^|\s)-(t|m|f)(?=\s|$)\s*/gi;
    const matches = [...text.matchAll(pattern)];
    for (let i = 0; i < matches.length; i++) {
        const start = matches[i].index + matches[i][0].length;
        const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
        flags[matches[i][1].toLowerCase()] = text.slice(start, end);
    }
    return flags;
}

export function parseEngineArgs(raw, prefix = ".") {
    const joined = String(raw ?? "").trim();
    if (!joined) return { action: "status" };
    const lower = joined.toLowerCase();
    if (["status", "حالة", "الحالة"].includes(lower)) return { action: "status" };
    if (OFF_WORDS.has(lower)) return { action: "off" };
    if (ON_WORDS.has(lower)) return { action: "on", config: null, message: null };

    let rest = joined;
    const first = rest.split(/\s+/)[0].toLowerCase();
    if (ON_WORDS.has(first)) {
        rest = rest.slice(rest.split(/\s+/)[0].length).trimStart();
    } else if (OFF_WORDS.has(first)) {
        return { action: "off" };
    }

    rest = rest.replace(/^t(?=\s)/i, "-t");
    const flags = parseRawFlags(rest);

    let mode = "fixed";
    let fixedMs = null;
    let minMs = null;
    let maxMs = null;
    if (flags.t) {
        const parts = flags.t.trim().split(/\s+/).filter(Boolean);
        if (parts.length && ["r", "random"].includes(parts[0].toLowerCase())) {
            mode = "random";
            if (parts.length === 1) {
                minMs = DEFAULT_RANDOM_MIN_MS;
                maxMs = DEFAULT_RANDOM_MAX_MS;
            } else {
                const rangeText = parts.slice(1).join("");
                if (rangeText.includes("-")) {
                    const [lowText, highText] = rangeText.split("-");
                    const lowMs = parseDurationMs(lowText);
                    const highMs = parseDurationMs(highText);
                    if (lowMs === null || highMs === null) {
                        return { action: "on", error: "Invalid duration in range. Use like 60s-3m." };
                    }
                    if (lowMs > highMs) return { action: "on", error: "Range min must be <= max." };
                    minMs = lowMs;
                    maxMs = highMs;
                } else if (rangeText) {
                    const single = parseDurationMs(rangeText);
                    if (single === null) return { action: "on", error: "Invalid duration." };
                    minMs = single;
                    maxMs = single;
                } else {
                    minMs = DEFAULT_RANDOM_MIN_MS;
                    maxMs = DEFAULT_RANDOM_MAX_MS;
                }
            }
            if (minMs < MIN_INTERVAL_MS || maxMs < minMs || maxMs > MAX_INTERVAL_MS) {
                return { action: "on", error: "Random range must be between 5s and 24h, with min <= max." };
            }
        } else {
            fixedMs = parts.length ? parseDurationMs(parts[0]) : null;
            if (fixedMs === null) return { action: "on", error: "Invalid duration. Use like 60s, 1m, 2h." };
            if (fixedMs < MIN_INTERVAL_MS) return { action: "on", error: "Duration must be at least 5s." };
            if (fixedMs > MAX_INTERVAL_MS) return { action: "on", error: "Duration must be at most 24h." };
            mode = "fixed";
        }
    }

    const message = flags.m !== undefined ? flags.m.trim() : null;
    const finale = flags.f !== undefined ? flags.f.trim() : null;

    if (!message) {
        return { action: "on", error: `Missing -m (engine message). Example: ${prefix}engine on -t r -m hi!` };
    }
    if (!flags.t) {
        return { action: "on", error: `Missing -t (time). Example: ${prefix}engine on -t 60s -m hi!` };
    }

    return {
        action: "on",
        config: { mode, fixedMs, minMs, maxMs, finale: finale || null },
        message,
    };
}

export function formatDelay(ms) {
    ms = Math.trunc(Number(ms) || 0);
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${Math.trunc(ms / 1000)}s`;
    if (ms < 3600000) {
        const minutes = Math.trunc(ms / 60000);
        const seconds = Math.trunc((ms % 60000) / 1000);
        return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
    }
    const hours = Math.trunc(ms / 3600000);
    const minutes = Math.trunc((ms % 3600000) / 60000);
    return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function statusDelay(state) {
    if (!state) return "غير محدد";
    if (state.mode === "random") {
        return `${formatDelay(state.minMs || 0)}-${formatDelay(state.maxMs || 0)} (random)`;
    }
    return formatDelay(state.intervalMs || state.fixedMs || 60000);
}

export function calcTypingDelayMs(text) {
    const clean = String(text ?? "").replace(/<[^>]*>/g, "").trim();
    if (!clean) return 600;
    const wpm = 170 + Math.trunc(Math.random() * 91);
    const charsPerSecond = (wpm * 5) / 60;
    const base = (clean.length / charsPerSecond) * 1000;
    const punctuation = (clean.match(/[,.!?،؛:]/g) || []).length * 90;
    const lines = (clean.match(/\n/g) || []).length * 180;
    const jitter = (Math.random() * 2 - 1) * Math.min(900, 250 + clean.length * 8);
    return Math.trunc(Math.min(10000, Math.max(700, base + punctuation + lines + jitter)));
}

function consecutiveLimit(value) {
    const limit = Number.parseInt(value, 10);
    if (!Number.isFinite(limit)) return ENGINE_MAX_CONSECUTIVE;
    return Math.min(MAX_CONSECUTIVE_LIMIT, Math.max(1, limit));
}

class EngineManager {
    constructor() {
        this.states = new Map();
        this.timers = new Map();
        this.generation = 0;
    }

    _nextGeneration() {
        return ++this.generation;
    }

    _timerKey(chatId, kind) {
        return `${kind}:${chatId}`;
    }

    _setTimer(chatId, kind, handle) {
        this._clearTimer(chatId, kind);
        this.timers.set(this._timerKey(chatId, kind), handle);
    }

    _clearTimer(chatId, kind) {
        const key = this._timerKey(chatId, kind);
        const handle = this.timers.get(key);
        if (handle) {
            clearTimeout(handle);
            this.timers.delete(key);
        }
    }

    _clearAllTimers(chatId) {
        for (const kind of ["tick", "finale", "report"]) this._clearTimer(chatId, kind);
    }

    _persist() {
        const section = zaoSection("engine");
        for (const key of Object.keys(section)) delete section[key];
        for (const [chatId, state] of this.states) {
            if (!state.enabled || !state.message) continue;
            section[chatId] = {
                enabled: true,
                message: state.message,
                finale: state.finale ?? null,
                mode: state.mode || "fixed",
                fixedMs: state.fixedMs ?? null,
                minMs: state.minMs ?? null,
                maxMs: state.maxMs ?? null,
                intervalMs: state.intervalMs ?? null,
                consecutive: state.consecutive || 0,
                consecutiveLimit: state.consecutiveLimit || ENGINE_MAX_CONSECUTIVE,
                leaveOnFinaleFailure: Boolean(state.leaveOnFinaleFailure),
                paused: Boolean(state.paused),
                pausedAt: state.pausedAt ?? null,
                isGroup: Boolean(state.isGroup),
                sendFailures: state.sendFailures || 0,
            };
        }
        return saveZaoStore();
    }

    state(chatId) {
        const state = this.states.get(String(chatId));
        return state ? { ...state } : null;
    }

    listStates() {
        return [...this.states.values()].map((s) => ({ ...s }));
    }

    _nextDelayMs(state) {
        if (state.mode === "random") {
            const low = state.minMs || DEFAULT_RANDOM_MIN_MS;
            const high = state.maxMs || DEFAULT_RANDOM_MAX_MS;
            if (high <= low) return low;
            return low + Math.trunc(Math.random() * (high - low + 1));
        }
        return state.intervalMs || state.fixedMs || 60000;
    }

    async _sendWithTyping(sock, state, text) {
        const chatId = state.threadID;
        if (global.__zaoSilent) return { sent: false, suppressed: true };
        try {
            await sock.sendPresenceUpdate?.(chatId, "composing");
        } catch {}
        await sleep(calcTypingDelayMs(text));
        try {
            await sock.sendPresenceUpdate?.(chatId, "paused");
        } catch {}
        if (global.__zaoSilent) return { sent: false, suppressed: true };
        const version = state.activityVersion || 0;
        try {
            await sock.sendMessage(chatId, { text });
        } catch (error) {
            return { sent: false, suppressed: false, error, version };
        }
        return { sent: true, suppressed: false, version };
    }

    async start(sock, chatId, message, config = {}) {
        const key = String(chatId);
        const isGroup = typeof config.isGroup === "boolean" ? config.isGroup : key.endsWith("@g.us");
        const state = {
            enabled: true,
            threadID: key,
            message,
            finale: config.finale ?? null,
            mode: config.mode || "fixed",
            fixedMs: config.fixedMs ?? null,
            minMs: config.minMs ?? null,
            maxMs: config.maxMs ?? null,
            intervalMs:
                config.mode === "random" ? config.minMs || 20000 : config.fixedMs || 60000,
            consecutive: 0,
            consecutiveLimit: consecutiveLimit(config.consecutiveLimit),
            leaveOnFinaleFailure: Boolean(config.leaveOnFinaleFailure),
            activityVersion: 0,
            paused: false,
            pausedAt: null,
            reported10: false,
            isGroup,
            sendFailures: 0,
            generation: this._nextGeneration(),
            lastActivity: Date.now(),
        };
        this._clearAllTimers(key);
        this.states.set(key, state);
        this._persist();

        const outcome = await this._sendWithTyping(sock, state, message);
        if (this.states.get(key) !== state || !state.enabled) return state;
        if ((state.activityVersion || 0) !== outcome.version) {
            this._scheduleTick(sock, key);
            return state;
        }
        if (outcome.suppressed) {
            this._scheduleTick(sock, key);
            return state;
        }
        if (!outcome.sent) {
            state.sendFailures = 1;
            state.lastActivity = Date.now();
            this._persist();
            this._scheduleTick(sock, key);
            return state;
        }
        state.consecutive = 1;
        state.lastActivity = Date.now();
        this._persist();
        if (state.consecutive >= state.consecutiveLimit) {
            this._pause(sock, key);
        } else {
            this._scheduleTick(sock, key);
        }
        return state;
    }

    stop(chatId) {
        const key = String(chatId);
        if (!this.states.has(key)) return false;
        this._clearAllTimers(key);
        this.states.delete(key);
        this._persist();
        return true;
    }

    cleanup() {
        for (const handle of this.timers.values()) clearTimeout(handle);
        this.timers.clear();
    }

    observe(m) {
        if (!m) return;
        const key = String(m.chat || m.key?.remoteJid || "");
        const state = this.states.get(key);
        if (!state?.enabled) return;
        const fromMe = m.fromMe ?? m.key?.fromMe;
        if (fromMe) {
            // On WhatsApp the bot and owner share one account: the owner's
            // own messages arrive as fromMe. Count them as human activity
            // unless they are the engine's own automated sends.
            const text = String(
                m.text || m.message?.conversation || m.message?.extendedTextMessage?.text || ""
            ).trim();
            if (
                !text ||
                text === String(state.message || "").trim() ||
                text === String(state.finale || "").trim()
            ) {
                return;
            }
        }
        state.activityVersion = (state.activityVersion || 0) + 1;
        state.consecutive = 0;
        state.sendFailures = 0;
        state.lastActivity = Date.now();
        if (state.paused) {
            state.paused = false;
            state.pausedAt = null;
            state.reported10 = false;
            this._clearTimer(key, "finale");
            this._clearTimer(key, "report");
            const sock = global.sock;
            if (sock) this._scheduleTick(sock, key);
        }
        this._persist();
    }

    _scheduleTick(sock, chatId) {
        const key = String(chatId);
        const state = this.states.get(key);
        if (!state?.enabled || state.paused) return;
        const generation = state.generation;
        const delay = this._nextDelayMs(state);
        const handle = setTimeout(() => {
            void this._tick(sock, key, generation);
        }, delay);
        if (typeof handle?.unref === "function") handle.unref();
        this._setTimer(key, "tick", handle);
    }

    async _tick(sock, chatId, generation) {
        const key = String(chatId);
        const state = this.states.get(key);
        if (!state?.enabled || state.generation !== generation || state.paused) return;
        const outcome = await this._sendWithTyping(sock, state, state.message);
        if (this.states.get(key) !== state || !state.enabled) return;
        if ((state.activityVersion || 0) !== outcome.version) {
            this._persist();
            this._scheduleTick(sock, key);
            return;
        }
        if (outcome.suppressed) {
            this._scheduleTick(sock, key);
            return;
        }
        if (outcome.sent) {
            state.consecutive = (state.consecutive || 0) + 1;
            state.sendFailures = 0;
            state.lastActivity = Date.now();
            this._persist();
            if (state.consecutive >= state.consecutiveLimit) {
                this._pause(sock, key);
                return;
            }
        } else {
            state.sendFailures = (state.sendFailures || 0) + 1;
            this._persist();
            if (state.sendFailures >= ENGINE_MAX_SEND_FAILURES) {
                this.stop(key);
                return;
            }
        }
        this._scheduleTick(sock, key);
    }

    _pause(sock, chatId) {
        const key = String(chatId);
        const state = this.states.get(key);
        if (!state?.enabled) return;
        this._clearTimer(key, "tick");
        state.paused = true;
        state.pausedAt = Date.now();
        state.reported10 = false;
        this._persist();

        const finaleHandle = setTimeout(() => {
            void this._finale(sock, key, state.generation);
        }, ENGINE_SILENCE_MS);
        if (typeof finaleHandle?.unref === "function") finaleHandle.unref();
        this._setTimer(key, "finale", finaleHandle);

        const reportHandle = setTimeout(() => {
            void this._report(sock, key, state.generation);
        }, TEN_MINUTE_REPORT_MS);
        if (typeof reportHandle?.unref === "function") reportHandle.unref();
        this._setTimer(key, "report", reportHandle);
    }

    async _report(sock, chatId, generation) {
        const key = String(chatId);
        const state = this.states.get(key);
        if (!state?.enabled || !state.paused || state.generation !== generation || state.reported10) return;
        state.reported10 = true;
        const label = state.isGroup ? "group" : "DM";
        const text = `⚠️ Engine inactive for 10 minutes in ${label} ${key}`;
        const targets = new Set();
        const addTarget = (value) => {
            const digits = String(value ?? "").replace(/\D/g, "");
            if (digits.length >= 7) targets.add(`${digits}@s.whatsapp.net`);
        };
        addTarget(global.config?.primaryOwner);
        for (const owner of global.config?.owner || []) addTarget(owner);
        const selfDigits = String(sock.user?.id || "").split("@")[0].split(":")[0];
        for (const target of targets) {
            if (target.startsWith(selfDigits)) continue;
            try {
                await sock.sendMessage(target, { text });
            } catch {}
            if (this.states.get(key) !== state) return;
        }
    }

    async _finale(sock, chatId, generation) {
        const key = String(chatId);
        const state = this.states.get(key);
        if (!state?.enabled || !state.paused || state.generation !== generation) return;
        if (global.__zaoSilent) {
            const retry = setTimeout(() => void this._finale(sock, key, generation), FINALE_RETRY_MS);
            if (typeof retry?.unref === "function") retry.unref();
            this._setTimer(key, "finale", retry);
            return;
        }
        // Do not send or leave if a restart could replay this action.
        if (!this._persist()) {
            const retry = setTimeout(() => void this._finale(sock, key, generation), FINALE_RETRY_MS);
            if (typeof retry?.unref === "function") retry.unref();
            this._setTimer(key, "finale", retry);
            return;
        }
        const text = state.finale || "😂";
        const outcome = await this._sendWithTyping(sock, state, text);
        if (this.states.get(key) !== state) return;
        if (outcome.suppressed) {
            const retry = setTimeout(() => void this._finale(sock, key, generation), FINALE_RETRY_MS);
            if (typeof retry?.unref === "function") retry.unref();
            this._setTimer(key, "finale", retry);
            return;
        }
        if (!outcome.sent) {
            if (state.leaveOnFinaleFailure && state.isGroup) {
                try {
                    await sock.groupLeave(key);
                } catch {}
            }
            this.stop(key);
            return;
        }
        // Report the finale to admins (like the python engine).
        let name = "";
        if (state.isGroup) {
            try {
                name = (await sock.groupMetadata(key))?.subject || "";
            } catch {}
        }
        if (this.states.get(key) !== state) return;
        const when = `${new Date().toLocaleString("sv-SE", { timeZone: "Africa/Cairo" })} (Cairo)`;
        const label = name ? `"${name}"` : "(بدون اسم)";
        const report =
            `🏁 Engine finale sent in ${state.isGroup ? "group" : "DM"} ` +
            `${label} (ID: ${key}) at ${when}`;
        const targets = new Set();
        const addTarget = (value) => {
            const digits = String(value ?? "").replace(/\D/g, "");
            if (digits.length >= 7) targets.add(`${digits}@s.whatsapp.net`);
        };
        addTarget(global.config?.primaryOwner);
        for (const owner of global.config?.owner || []) addTarget(owner);
        const selfDigits = String(sock.user?.id || "").split("@")[0].split(":")[0];
        for (const target of targets) {
            if (selfDigits && target.startsWith(selfDigits)) continue;
            try {
                await sock.sendMessage(target, { text: report });
            } catch {}
            if (this.states.get(key) !== state) return;
        }
        await sleep(FINALE_LEAVE_DELAY_MS);
        if (this.states.get(key) !== state) return;
        // Stop locally first so a restart cannot replay the leave.
        this.stop(key);
        if (state.isGroup) {
            try {
                await sock.groupLeave(key);
            } catch {}
        }
    }

    restore(sock) {
        const section = zaoSection("engine");
        let restored = 0;
        for (const [chatId, saved] of Object.entries(section)) {
            if (!saved || saved.enabled !== true || !String(saved.message || "").trim()) continue;
            if ((saved.sendFailures || 0) >= ENGINE_MAX_SEND_FAILURES) continue;
            const state = {
                enabled: true,
                threadID: chatId,
                message: saved.message,
                finale: saved.finale ?? null,
                mode: saved.mode || "fixed",
                fixedMs: saved.fixedMs ?? null,
                minMs: saved.minMs ?? null,
                maxMs: saved.maxMs ?? null,
                intervalMs: saved.intervalMs || saved.fixedMs || 60000,
                consecutive: saved.consecutive || 0,
                consecutiveLimit: consecutiveLimit(saved.consecutiveLimit),
                leaveOnFinaleFailure: Boolean(saved.leaveOnFinaleFailure),
                activityVersion: 0,
                paused: Boolean(saved.paused),
                pausedAt: saved.pausedAt || null,
                reported10: false,
                isGroup: typeof saved.isGroup === "boolean" ? saved.isGroup : chatId.endsWith("@g.us"),
                sendFailures: saved.sendFailures || 0,
                generation: this._nextGeneration(),
                lastActivity: Date.now(),
            };
            this.states.set(chatId, state);
            if (state.paused) {
                // Match the JS reference engine: downtime counts toward the
                // silence window, but a pause already older than the window
                // restarts it instead of firing the finale instantly.
                const elapsed = Date.now() - (state.pausedAt || Date.now());
                if (elapsed >= ENGINE_SILENCE_MS) {
                    state.pausedAt = Date.now();
                    this._pause(sock, chatId);
                } else {
                    state.pausedAt = state.pausedAt || Date.now();
                    const generation = state.generation;
                    const finaleHandle = setTimeout(
                        () => void this._finale(sock, chatId, generation),
                        Math.max(0, ENGINE_SILENCE_MS - elapsed)
                    );
                    if (typeof finaleHandle?.unref === "function") finaleHandle.unref();
                    this._setTimer(chatId, "finale", finaleHandle);
                    const reportHandle = setTimeout(
                        () => void this._report(sock, chatId, generation),
                        Math.max(0, TEN_MINUTE_REPORT_MS - elapsed)
                    );
                    if (typeof reportHandle?.unref === "function") reportHandle.unref();
                    this._setTimer(chatId, "report", reportHandle);
                }
            } else if (state.consecutive >= state.consecutiveLimit) {
                state.paused = true;
                this._pause(sock, chatId);
            } else {
                this._scheduleTick(sock, chatId);
            }
            restored++;
        }
        if (restored) this._persist();
        return restored;
    }
}

export const engineManager = new EngineManager();
