/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, renderHook } from "@testing-library/react";
import { useTagEditor } from "@/common/gallery/tageditor";

jest.mock("@/api/tags/taggetter", () => ({
    __esModule: true,
    default: jest.fn(),
}));
jest.mock("@/api/tags/tagadder", () => ({
    __esModule: true,
    default: jest.fn(),
}));
jest.mock("@/api/tags/tagremover", () => ({
    __esModule: true,
    default: jest.fn(),
}));

import TagGetter from "@/api/tags/taggetter";
import TagAdder from "@/api/tags/tagadder";
import TagRemover from "@/api/tags/tagremover";

type Ok<T> = { ok: true; value: T };
type Err = { ok: false; error: { message: string } };

function ok<T>(value: T): Ok<T> {
    return { ok: true, value };
}
function err(message: string): Err {
    return { ok: false, error: { message } };
}

beforeAll(() => {
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback): number => {
        cb(0);
        return 0;
    }) as typeof globalThis.requestAnimationFrame;
});

describe("common/gallery/tageditor.useTagEditor", () => {
    function setup(initial: {
        selectedId: number | null;
        initialTagsById?: Record<number, string[]>;
        currentTags?: string[] | null;
    }) {
        const initialTagsById = initial.initialTagsById ?? {};
        const selectedId = initial.selectedId;

        let latest:
            | {
                  tagsById: Record<number, string[]>;
                  setTagsById: React.Dispatch<
                      React.SetStateAction<Record<number, string[]>>
                  >;
                  currentTags: string[] | null;
              }
            | undefined;

        const Wrapper: React.FC<{ children: React.ReactNode }> = ({
            children,
        }) => {
            const [tagsById, setTagsById] =
                React.useState<Record<number, string[]>>(initialTagsById);

            const currentTags =
                initial.currentTags ??
                (selectedId === null ? null : (tagsById[selectedId] ?? null));

            latest = { tagsById, setTagsById, currentTags };

            return React.createElement(React.Fragment, null, children);
        };

        const hook = renderHook(
            () => {
                const st = latest!;
                return useTagEditor({
                    selectedId,
                    tagsById: st.tagsById,
                    setTagsById: st.setTagsById,
                    currentTags: st.currentTags,
                });
            },
            { wrapper: Wrapper },
        );

        return hook;
    }

    beforeEach(() => {
        jest.clearAllMocks();
        (TagGetter as jest.Mock).mockResolvedValue(
            ok(["beach", "rock", "snow"]),
        );
        (TagAdder as jest.Mock).mockResolvedValue(ok([]));
        (TagRemover as jest.Mock).mockResolvedValue(ok([]));
    });

    it("openAddEditor opens editor, loads all tags once, and sets loading flags", async () => {
        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: ["beach"] },
        });

        expect(result.current.addOpen).toBe(false);

        await act(async () => {
            await result.current.openAddEditor();
        });

        expect(result.current.addOpen).toBe(true);
        expect(TagGetter).toHaveBeenCalledTimes(1);
        expect(result.current.allTagsLoading).toBe(false);
    });

    it("addTagToSelected normalizes and adds tag; prevents duplicates and shows info", async () => {
        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: ["beach"] },
        });

        await act(async () => {
            await result.current.openAddEditor();
        });

        // type a tag with extra whitespace
        await act(async () => {
            result.current.onAddValueChange("  new   tag  ");
        });

        await act(async () => {
            await result.current.addTagToSelected();
        });

        expect(TagAdder).toHaveBeenCalledTimes(1);
        expect(TagAdder).toHaveBeenCalledWith([1], ["new tag"]);
        expect(result.current.tagMutateError).toBe(null);

        // editor stays open with a cleared input, ready for the next tag
        expect(result.current.addOpen).toBe(true);
        expect(result.current.addValue).toBe("");

        // duplicate path
        await act(async () => {
            result.current.onAddValueChange("beach");
        });

        await act(async () => {
            await result.current.addTagToSelected();
        });

        // should not call TagAdder for duplicates
        expect(TagAdder).toHaveBeenCalledTimes(1);
        expect(result.current.tagMutateInfo).toBe(
            `Tag "beach" already exists.`,
        );
        expect(result.current.addOpen).toBe(true);
        expect(result.current.addValue).toBe("");
    });

    it("clears the input before the add request finishes", async () => {
        let resolveAdd: (v: Ok<string[]>) => void = () => {};
        (TagAdder as jest.Mock).mockImplementationOnce(
            () => new Promise((r) => (resolveAdd = r)),
        );

        const { result } = setup({ selectedId: 1, initialTagsById: { 1: [] } });

        await act(async () => {
            await result.current.openAddEditor();
        });
        await act(async () => {
            result.current.onAddValueChange("autumn");
        });

        let pending: Promise<void> = Promise.resolve();
        await act(async () => {
            pending = result.current.addTagToSelected();
        });

        // request still in flight, input already empty, tag shown optimistically
        expect(result.current.addValue).toBe("");
        expect(result.current.tagMutating).toBe(true);
        expect(result.current.addOpen).toBe(true);

        await act(async () => {
            resolveAdd(ok([]));
            await pending;
        });
        expect(result.current.tagMutating).toBe(false);
    });

    it("two quick adds both stick (no lost optimistic update)", async () => {
        const resolvers: Array<(v: Ok<string[]>) => void> = [];
        (TagAdder as jest.Mock).mockImplementation(
            () => new Promise((r) => resolvers.push(r)),
        );

        const { result } = setup({ selectedId: 1, initialTagsById: { 1: [] } });

        await act(async () => {
            await result.current.openAddEditor();
        });

        const pending: Promise<void>[] = [];
        await act(async () => {
            result.current.onAddValueChange("autumn");
        });
        await act(async () => {
            pending.push(result.current.addTagToSelected());
        });
        await act(async () => {
            result.current.onAddValueChange("campus");
        });
        await act(async () => {
            pending.push(result.current.addTagToSelected());
        });

        expect(TagAdder).toHaveBeenNthCalledWith(1, [1], ["autumn"]);
        expect(TagAdder).toHaveBeenNthCalledWith(2, [1], ["campus"]);

        await act(async () => {
            resolvers.forEach((r) => r(ok([])));
            await Promise.all(pending);
        });

        // the second add must not overwrite the first one's optimistic update
        await act(async () => {
            result.current.onAddValueChange("autumn");
        });
        await act(async () => {
            await result.current.addTagToSelected();
        });
        expect(result.current.tagMutateInfo).toBe(
            `Tag "autumn" already exists.`,
        );
        expect(TagAdder).toHaveBeenCalledTimes(2);
    });

    it("failed add rolls back, shows the error, and restores the typed text", async () => {
        (TagAdder as jest.Mock).mockResolvedValueOnce(err("server down"));

        const { result } = setup({ selectedId: 1, initialTagsById: { 1: [] } });

        await act(async () => {
            await result.current.openAddEditor();
        });
        await act(async () => {
            result.current.onAddValueChange("autumn");
        });
        await act(async () => {
            await result.current.addTagToSelected();
        });

        expect(result.current.tagMutateError).toBe("server down");
        expect(result.current.addValue).toBe("autumn");
        expect(result.current.tagMutating).toBe(false);
    });

    it("Escape closes the add editor", async () => {
        const { result } = setup({ selectedId: 1, initialTagsById: { 1: [] } });

        await act(async () => {
            await result.current.openAddEditor();
        });
        await act(async () => {
            result.current.onAddValueChange("half typed");
        });
        await act(async () => {
            await result.current.onAddInputKeyDown("Escape");
        });

        expect(result.current.addOpen).toBe(false);
        expect(result.current.addValue).toBe("");
    });

    it("removeTagFromSelected does optimistic update; rolls back and sets error on failure", async () => {
        (TagRemover as jest.Mock).mockResolvedValueOnce(err("nope"));

        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: ["beach", "rock"] },
        });

        await act(async () => {
            await result.current.removeTagFromSelected("rock");
        });

        expect(TagRemover).toHaveBeenCalledTimes(1);
        expect(TagRemover).toHaveBeenCalledWith([1], ["rock"]);

        expect(result.current.tagMutateError).toBe("nope");
    });

    it("toggleSuggestions: if has needle and not pinned, first click disables suggestions", async () => {
        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: [] },
        });

        await act(async () => {
            await result.current.openAddEditor();
        });

        await act(async () => {
            result.current.onAddValueChange("be");
        });

        // first toggle with needle and not pinned -> disabled + closed
        await act(async () => {
            await result.current.toggleSuggestions();
        });

        expect(result.current.tagSuggestDisabled).toBe(true);
        expect(result.current.tagSuggestOpen).toBe(false);

        // toggling again should re-enable; since needle exists, it should open
        await act(async () => {
            await result.current.toggleSuggestions();
        });

        expect(result.current.tagSuggestDisabled).toBe(false);
        expect(result.current.tagSuggestOpen).toBe(true);
    });

    it("keyboard: ArrowDown/ArrowUp moves selection when suggestions exist; Enter adds chosen suggestion", async () => {
        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: [] },
        });

        await act(async () => {
            await result.current.openAddEditor();
        });

        await act(async () => {
            result.current.onAddValueChange("be");
        });

        // ensure suggestions open
        await act(async () => {
            result.current.onAddInputFocusOrClick();
        });

        expect(result.current.tagSuggestions.length).toBeGreaterThan(0);

        const start = result.current.tagSuggestIndex;

        await act(async () => {
            await result.current.onAddInputKeyDown("ArrowDown");
        });
        expect(result.current.tagSuggestIndex).toBe(
            Math.min(start + 1, result.current.tagSuggestions.length - 1),
        );

        await act(async () => {
            await result.current.onAddInputKeyDown("ArrowUp");
        });
        // back above the list: nothing picked
        expect(result.current.tagSuggestIndex).toBe(-1);

        // pick the first suggestion again; Enter adds it instead of the typed text
        await act(async () => {
            await result.current.onAddInputKeyDown("ArrowDown");
        });
        const picked = result.current.tagSuggestions[0];
        await act(async () => {
            await result.current.onAddInputKeyDown("Enter");
        });

        expect(TagAdder).toHaveBeenCalledTimes(1);
        expect(TagAdder).toHaveBeenCalledWith([1], [picked]);
    });

    it("Enter adds exactly the typed text when no suggestion was picked", async () => {
        (TagGetter as jest.Mock).mockResolvedValue(ok(["autumncampus"]));
        const { result } = setup({ selectedId: 1, initialTagsById: { 1: [] } });

        await act(async () => {
            await result.current.openAddEditor();
        });
        await act(async () => {
            result.current.onAddValueChange("campus");
        });

        // the dropdown is showing a longer match...
        expect(result.current.showTagDropdown).toBe(true);
        expect(result.current.tagSuggestions).toEqual(["autumncampus"]);

        // ...but Enter must not swap it in
        await act(async () => {
            await result.current.onAddInputKeyDown("Enter");
        });
        expect(TagAdder).toHaveBeenCalledWith([1], ["campus"]);
    });

    it("toggleSuggestions pins (nextPinned=true)", async () => {
        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: ["beach"] },
        });

        await act(async () => {
            await result.current.openAddEditor();
        });

        await act(async () => {
            result.current.onAddValueChange(""); // hasNeedle = false
        });

        expect(result.current.tagSuggestPinned).toBe(false);

        await act(async () => {
            await result.current.toggleSuggestions();
        });

        expect(result.current.tagSuggestPinned).toBe(true);
        expect(result.current.tagSuggestIndex).toBe(-1);
        expect(result.current.tagSuggestOpen).toBe(true);
    });

    it("toggleSuggestions unpins (nextPinned=false)", async () => {
        const { result } = setup({
            selectedId: 1,
            initialTagsById: { 1: [] },
        });

        await act(async () => {
            await result.current.openAddEditor();
        });

        await act(async () => {
            result.current.onAddValueChange(""); // hasNeedle=false
        });
        await act(async () => {
            await result.current.toggleSuggestions(); // pinned -> true, open -> true
        });

        expect(result.current.tagSuggestPinned).toBe(true);
        expect(result.current.tagSuggestOpen).toBe(true);

        await act(async () => {
            await result.current.toggleSuggestions(); // nextPinned=false, open = false
        });

        expect(result.current.tagSuggestPinned).toBe(false);
        expect(result.current.tagSuggestOpen).toBe(false);

        await act(async () => {
            await result.current.toggleSuggestions(); // pin again
        });
        expect(result.current.tagSuggestPinned).toBe(true);

        await act(async () => {
            result.current.onAddValueChange("be"); // hasNeedle=true
        });

        await act(async () => {
            await result.current.toggleSuggestions(); // unpin; open = hasNeedle && !disabled => true
        });

        expect(result.current.tagSuggestPinned).toBe(false);
        expect(result.current.tagSuggestDisabled).toBe(false);
        expect(result.current.tagSuggestOpen).toBe(true);
    });
});
