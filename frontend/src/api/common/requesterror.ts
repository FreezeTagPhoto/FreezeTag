import type { RequestError } from "@/api/common/apihandler";

// Turns a failed request into a short message, preferring the backend's {"error": ...} text.
export async function requestErrorToMessage(
    err: RequestError,
): Promise<string> {
    try {
        const text = await err.response.text();
        if (!text) return err.response.statusText || `HTTP ${err.status_code}`;

        try {
            const json = JSON.parse(text) as unknown;
            if (
                json &&
                typeof json === "object" &&
                "error" in json &&
                typeof (json as { error: unknown }).error === "string"
            ) {
                return (json as { error: string }).error;
            }
        } catch {
            // ignore
        }

        return text;
    } catch {
        return err.status_code === 0
            ? "Network error"
            : `HTTP ${err.status_code}`;
    }
}
