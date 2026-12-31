import { afterEach, describe, expect, test } from "bun:test";
import games, { PUZZLES } from "../src/plugins/games/games.js";

const makeMessage = (chat = "chat-1", sender = "player-1") => {
    const replies = [];
    return {
        chat,
        sender,
        replies,
        reply: async (text) => {
            replies.push(text);
        },
    };
};

const runCommand = (m, command, text = "") =>
    games(m, {
        command,
        text,
        args: text ? text.split(/\s+/u) : [],
        usedPrefix: ".",
    });

afterEach(async () => {
    await games.cleanup();
});

describe("WhatsApp games commands", () => {
    test("lists every game and supporting command", async () => {
        const m = makeMessage();
        await runCommand(m, "لعبة");

        expect(m.replies[0]).toContain(".فكك");
        expect(m.replies[0]).toContain(".انمي");
        expect(m.replies[0]).toContain(".فزورة");
        expect(m.replies[0]).toContain(".جاوب");
    });

    test("starts a word scramble, checks answers, and awards a point", async () => {
        const m = makeMessage();
        const originalRandom = Math.random;
        Math.random = () => 0;

        try {
            await runCommand(m, "فكك");
            expect(m.replies[0]).toContain("تفكيك الكلمات");
            expect(m.replies[0]).toContain(".جاوب");

            await runCommand(m, "جاوب", "قلم");
            expect(m.replies[1]).toContain("ليست الإجابة الصحيحة");

            await runCommand(m, "جاوب", "كِتاب");
            expect(m.replies[2]).toContain("إجابة صحيحة");

            await runCommand(m, "نقاط");
            expect(m.replies[3]).toContain("1");
        } finally {
            Math.random = originalRandom;
        }
    });

    test("accepts the تفكيك alias for the word game", async () => {
        const m = makeMessage();
        const originalRandom = Math.random;
        Math.random = () => 0;

        try {
            await runCommand(m, "تفكيك");
            expect(m.replies[0]).toContain("تفكيك الكلمات");
        } finally {
            Math.random = originalRandom;
        }
    });

    test("supports anime and riddle rounds with hints", async () => {
        const m = makeMessage();
        const originalRandom = Math.random;
        Math.random = () => 0;

        try {
            await runCommand(m, "انمي");
            expect(m.replies[0]).toContain("تخمين شخصية");
            await runCommand(m, "تلميح");
            expect(m.replies[1]).toContain("تلميح:");
            await runCommand(m, "جاوب", "لوفي");
            expect(m.replies[2]).toContain("إجابة صحيحة");

            await runCommand(m, "فزورة");
            expect(m.replies[3]).toContain("الفوازير");
            await runCommand(m, "جاوب", "الحفرة");
            expect(m.replies[4]).toContain("إجابة صحيحة");
        } finally {
            Math.random = originalRandom;
        }
    });

    test("accepts both a short and a full character name", async () => {
        const m = makeMessage("luffy-chat", "player-1");
        const originalRandom = Math.random;
        Math.random = () => 0;

        try {
            await runCommand(m, "انمي");
            await runCommand(m, "جاوب", "Luffy");
            expect(m.replies[1]).toContain("إجابة صحيحة");

            await runCommand(m, "انمي");
            await runCommand(m, "جاوب", "Monkey D. Luffy");
            expect(m.replies[3]).toContain("إجابة صحيحة");
        } finally {
            Math.random = originalRandom;
        }
    });

    test("includes manhwa and novel characters and accepts short names", async () => {
        const manhwaIndex = PUZZLES.anime.findIndex(
            (puzzle) => puzzle.category === "مانهوا"
        );
        const novelIndex = PUZZLES.anime.findIndex(
            (puzzle) => puzzle.category === "رواية"
        );
        expect(manhwaIndex).toBeGreaterThanOrEqual(0);
        expect(novelIndex).toBeGreaterThanOrEqual(0);

        const manhwa = makeMessage("manhwa-chat", "player-1");
        const novel = makeMessage("novel-chat", "player-1");
        const originalRandom = Math.random;

        try {
            Math.random = () => (manhwaIndex + 0.1) / PUZZLES.anime.length;
            await runCommand(manhwa, "انمي");
            await runCommand(manhwa, "جاوب", "جين وو");
            expect(manhwa.replies[1]).toContain("إجابة صحيحة");

            Math.random = () => (novelIndex + 0.1) / PUZZLES.anime.length;
            await runCommand(novel, "انمي");
            await runCommand(novel, "جاوب", "هاري");
            expect(novel.replies[1]).toContain("إجابة صحيحة");
        } finally {
            Math.random = originalRandom;
        }
    });

    test("keeps one active round per chat and allows ending it", async () => {
        const first = makeMessage("shared-chat", "player-1");
        const second = makeMessage("shared-chat", "player-2");
        const originalRandom = Math.random;
        Math.random = () => 0;

        try {
            await runCommand(first, "فكك");
            await runCommand(second, "فزورة");
            expect(second.replies[0]).toContain("جولة");

            await runCommand(second, "انهاء");
            expect(second.replies[1]).toContain("إيقاف الجولة");
            await runCommand(second, "فزورة");
            expect(second.replies[2]).toContain("الفوازير");
        } finally {
            Math.random = originalRandom;
        }
    });

    test("isolates game sessions and scores between chats", async () => {
        const first = makeMessage("chat-a", "player-1");
        const second = makeMessage("chat-b", "player-1");
        const originalRandom = Math.random;
        Math.random = () => 0;

        try {
            await runCommand(first, "فكك");
            await runCommand(second, "جاوب", "كتاب");
            expect(second.replies[0]).toContain("لا توجد جولة نشطة");

            await runCommand(first, "جاوب", "كتاب");
            await runCommand(second, "نقاط");
            expect(second.replies[1]).toContain("0");
        } finally {
            Math.random = originalRandom;
        }
    });
});
