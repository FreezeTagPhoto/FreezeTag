import { requestErrorToMessage } from "@/api/common/requesterror";

const err = (status_code: number, response: Partial<Response>) => ({
    status_code,
    response: response as Response,
});

describe("requestErrorToMessage", () => {
    it("prefers the backend's error field", async () => {
        const res = err(400, { text: async () => '{"error":"not allowed"}' });
        expect(await requestErrorToMessage(res)).toBe("not allowed");
    });

    it("falls back to the raw text, then the status", async () => {
        expect(
            await requestErrorToMessage(err(500, { text: async () => "boom" })),
        ).toBe("boom");
        expect(
            await requestErrorToMessage(
                err(502, { text: async () => "", statusText: "Bad Gateway" }),
            ),
        ).toBe("Bad Gateway");
        expect(
            await requestErrorToMessage(
                err(503, { text: async () => "", statusText: "" }),
            ),
        ).toBe("HTTP 503");
    });

    it("handles unreadable bodies", async () => {
        const unreadable = (code: number) =>
            err(code, {
                text: async () => {
                    throw new Error("nope");
                },
            });
        expect(await requestErrorToMessage(unreadable(0))).toBe(
            "Network error",
        );
        expect(await requestErrorToMessage(unreadable(500))).toBe("HTTP 500");
    });
});
