import { afterEach, describe, expect, test } from "bun:test";
import { getBotSettings, updateBotSettings } from "../src/lib/bot-settings.js";
import addAdmin from "../src/plugins/owner/addadmin.js";
import rest from "../src/plugins/owner/rest.js";

describe("bot owner commands", () => {
    const originalConfig = global.config;
    const originalReloadHandler = global.reloadHandler;
    const originalLogger = global.logger;

    afterEach(() => {
        global.config = originalConfig;
        global.reloadHandler = originalReloadHandler;
        global.logger = originalLogger;
    });

    test("addadmin saves a known username as a persistent bot owner", async () => {
        const initialSettings = await getBotSettings();
        const target = "added-owner-test@lid";
        const replies = [];
        const sock = {
            getChats: () => [{ id: target, username: "test-helper" }],
        };
        global.config = {
            owner: [],
            primaryOwner: "first-owner@s.whatsapp.net",
        };

        try {
            await addAdmin(
                {
                    chat: "test-chat@s.whatsapp.net",
                    mentionedJid: [],
                    quoted: null,
                    reply: async (text) => replies.push(text),
                },
                {
                    sock,
                    text: "test-helper",
                    participants: [],
                    usedPrefix: ".",
                }
            );

            expect((await getBotSettings()).botOwners).toContain(target);
            expect(replies).toEqual(["تمت إضافته إلى مالكي البوت."]);
        } finally {
            await updateBotSettings((settings) => ({
                ...settings,
                botOwners: initialSettings.botOwners || [],
            }));
        }
    });

    test("rest reconnects the bot socket and sends one short status", async () => {
        let restartedWithSocket = false;
        const replies = [];
        global.reloadHandler = async (restartSocket) => {
            restartedWithSocket = restartSocket;
        };

        await rest(
            { reply: async (text) => replies.push(text) },
            {}
        );

        expect(restartedWithSocket).toBe(true);
        expect(replies).toEqual(["جارٍ إعادة تشغيل البوت."]);
    });

    test("rest reports a reconnect failure instead of leaving an unhandled error", async () => {
        const replies = [];
        global.reloadHandler = async () => {
            throw new Error("socket unavailable");
        };
        global.logger = { error() {} };

        await rest({ reply: async (text) => replies.push(text) }, {});

        expect(replies).toEqual([
            "جارٍ إعادة تشغيل البوت.",
            "فشلت إعادة تشغيل اتصال البوت. تحقق من سجل التشغيل.",
        ]);
    });

    test("administrative commands are bot-owner-only", () => {
        expect(addAdmin.owner).toBe(true);
        expect(rest.owner).toBe(true);
        expect(addAdmin.command.test("addadmin")).toBe(true);
        expect(rest.command.test("rest")).toBe(true);
    });
});
