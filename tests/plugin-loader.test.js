import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { loadPlugins } from "../src/lib/core/connection.js";

describe("plugin loader", () => {
    test("imports every registered command without opening WhatsApp", async () => {
        const original = {
            sock: global.sock,
            plugins: global.plugins,
            logger: global.logger,
        };
        const listeners = new Map();
        const errors = [];
        global.sock = {
            ev: {
                on(event, listener) {
                    const set = listeners.get(event) || new Set();
                    set.add(listener);
                    listeners.set(event, set);
                },
                off(event, listener) {
                    listeners.get(event)?.delete(listener);
                },
            },
        };
        global.plugins = {};
        global.logger = {
            info() {},
            error(...args) {
                errors.push(args);
            },
        };

        try {
            const result = await loadPlugins(join(process.cwd(), "src", "plugins"));

            expect(result.failed).toBe(0);
            expect(result.success).toBe(38);
            expect(errors).toHaveLength(0);
            expect(Object.keys(global.plugins)).toContain("ai/ai-openai.js");
            expect(Object.keys(global.plugins)).toContain("games/games.js");
            expect(Object.keys(global.plugins)).toContain("owner/owner-addme.js");
            expect(Object.keys(global.plugins)).toContain("info/info-owner.js");
            for (const plugin of Object.values(global.plugins)) {
                expect(typeof plugin).toBe("function");
                expect(plugin.command).toBeInstanceOf(RegExp);
                expect(Array.isArray(plugin.help)).toBe(true);
            }
        } finally {
            for (const plugin of Object.values(global.plugins)) {
                await plugin.cleanup?.();
            }
            global.sock = original.sock;
            global.plugins = original.plugins;
            global.logger = original.logger;
        }
    });
});
