"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import TagGetter from "@/api/tags/taggetter";
import TagAdder from "@/api/tags/tagadder";
import TagRemover from "@/api/tags/tagremover";
import { normalizeTag, rankTag } from "@/common/gallery/tags";

const NO_SUGGESTION = -1;

export type UseTagEditorArgs = {
    selectedId: number | null;
    tagsById: Record<number, string[]>;
    setTagsById: React.Dispatch<React.SetStateAction<Record<number, string[]>>>;
    currentTags: string[] | null;
};

export type UseTagEditorReturn = {
    // mutation status
    tagMutating: boolean;
    tagMutateError: string | null;
    tagMutateInfo: string | null;

    // editor state
    addOpen: boolean;
    addValue: string;
    addInputRef: React.RefObject<HTMLInputElement | null>;
    addEditorRef: React.RefObject<HTMLDivElement | null>;

    // suggestions / all-tags
    allTagsLoading: boolean;
    tagSuggestOpen: boolean;
    tagSuggestPinned: boolean;
    tagSuggestIndex: number;
    tagSuggestDisabled: boolean;

    tagSuggestions: string[];
    showTagDropdown: boolean;

    // actions
    openAddEditor: () => Promise<void>;
    closeAddEditor: () => void;

    removeTagFromSelected: (tag: string) => Promise<void>;
    addTagToSelected: (tagOverride?: string) => Promise<void>;

    toggleSuggestions: () => Promise<void>;

    // input event handlers
    onAddValueChange: (value: string) => void;
    onAddInputFocusOrClick: () => void;
    onAddInputKeyDown: (key: string) => Promise<void>;

    // for suggestion hover
    setTagSuggestIndex: React.Dispatch<React.SetStateAction<number>>;
};

export function useTagEditor({
    selectedId,
    tagsById,
    setTagsById,
    currentTags,
}: UseTagEditorArgs): UseTagEditorReturn {
    // count of in-flight tag requests, so several quick adds don't clear each other's state
    const [pendingMutations, setPendingMutations] = useState(0);
    const tagMutating = pendingMutations > 0;
    const [tagMutateError, setTagMutateError] = useState<string | null>(null);
    const [tagMutateInfo, setTagMutateInfo] = useState<string | null>(null);

    const [addOpen, setAddOpen] = useState(false);
    const [addValue, setAddValue] = useState("");
    const addInputRef = useRef<HTMLInputElement | null>(null);
    const addEditorRef = useRef<HTMLDivElement | null>(null);

    const [allTags, setAllTags] = useState<string[] | null>(null);
    const [allTagsLoading, setAllTagsLoading] = useState(false);

    const [tagSuggestOpen, setTagSuggestOpen] = useState(false);
    const [tagSuggestPinned, setTagSuggestPinned] = useState(false);
    // NO_SUGGESTION means Enter adds exactly what was typed; a suggestion is
    // only used once the user picks one with the arrow keys or the mouse
    const [tagSuggestIndex, setTagSuggestIndex] = useState(NO_SUGGESTION);
    const [tagSuggestDisabled, setTagSuggestDisabled] = useState(false);

    const ensureAllTagsLoaded = useCallback(async () => {
        if (allTags !== null || allTagsLoading) return;
        setAllTagsLoading(true);
        const res = await TagGetter();
        if (res.ok) setAllTags(res.value);
        else setAllTags([]);
        setAllTagsLoading(false);
    }, [allTags, allTagsLoading]);

    // functional update so concurrent mutations always see the latest tag list
    const updateTagsFor = useCallback(
        (id: number, update: (prev: string[]) => string[]) => {
            setTagsById((prev) => ({ ...prev, [id]: update(prev[id] ?? []) }));
        },
        [setTagsById],
    );

    const removeTagFromSelected = useCallback(
        async (tag: string) => {
            if (selectedId === null) return;

            const id = selectedId;

            setTagMutateError(null);
            setTagMutateInfo(null);
            setPendingMutations((n) => n + 1);

            updateTagsFor(id, (prev) => prev.filter((t) => t !== tag));

            const res = await TagRemover([id], [tag]);
            setPendingMutations((n) => n - 1);

            if (!res.ok) {
                updateTagsFor(id, (prev) =>
                    prev.includes(tag) ? prev : [...prev, tag],
                );
                setTagMutateError(res.error.message);
                return;
            }

            if (res.value.length > 0) {
                setTagMutateInfo(res.value.join(" • "));
            }
        },
        [selectedId, updateTagsFor],
    );

    const closeAddEditor = useCallback(() => {
        setAddOpen(false);
        setAddValue("");
        setTagSuggestOpen(false);
        setTagSuggestPinned(false);
        setTagSuggestIndex(NO_SUGGESTION);
        setTagSuggestDisabled(false);
    }, []);

    const openAddEditor = useCallback(async () => {
        setAddOpen(true);
        setAddValue("");
        setTagSuggestIndex(NO_SUGGESTION);
        setTagSuggestOpen(false);
        setTagSuggestPinned(false);
        setTagSuggestDisabled(false);
        await ensureAllTagsLoaded();
    }, [ensureAllTagsLoaded]);

    const addTagToSelected = useCallback(
        async (tagOverride?: string) => {
            if (selectedId === null) return;

            const id = selectedId;
            const tag = normalizeTag(tagOverride ?? addValue);
            if (!tag) return;

            // clear the input right away and keep the editor open, so the
            // next tag can be typed while this one is still being saved
            setAddValue("");
            setTagSuggestIndex(NO_SUGGESTION);
            setTagSuggestOpen(tagSuggestPinned);
            requestAnimationFrame(() => addInputRef.current?.focus());

            if ((tagsById[id] ?? []).includes(tag)) {
                setTagMutateError(null);
                setTagMutateInfo(`Tag "${tag}" already exists.`);
                return;
            }

            setTagMutateError(null);
            setTagMutateInfo(null);
            setPendingMutations((n) => n + 1);

            updateTagsFor(id, (prev) =>
                prev.includes(tag) ? prev : [...prev, tag],
            );

            const res = await TagAdder([id], [tag]);
            setPendingMutations((n) => n - 1);

            if (!res.ok) {
                updateTagsFor(id, (prev) => prev.filter((t) => t !== tag));
                setTagMutateError(res.error.message);
                // give the text back if the user hasn't started a new tag
                setAddValue((current) => (current === "" ? tag : current));
                return;
            }

            // keep suggestion list fresh
            setAllTags((prev) => {
                if (!prev) return prev;
                return prev.includes(tag) ? prev : [...prev, tag];
            });

            // notify the rest of the app that a new tag was created
            if (typeof window !== "undefined") {
                window.dispatchEvent(
                    new CustomEvent("freezetag:tag-created", {
                        detail: { tag },
                    }),
                );
            }

            if (res.value.length > 0) setTagMutateInfo(res.value.join(" • "));
        },
        [selectedId, addValue, tagsById, tagSuggestPinned, updateTagsFor],
    );

    // reset tag editor UI when changing images
    useEffect(() => {
        setTagMutateError(null);
        setTagMutateInfo(null);
        closeAddEditor();
    }, [selectedId, closeAddEditor]);

    // focus input when opening editor
    useEffect(() => {
        if (!addOpen) return;
        requestAnimationFrame(() => addInputRef.current?.focus());
    }, [addOpen]);

    const tagSuggestions = useMemo(() => {
        if (!addOpen) return [];
        if (!allTags || allTags.length === 0) return [];

        const current = new Set((currentTags ?? []).map((t) => t));
        const candidates = allTags.filter((t) => !current.has(t));

        const needle = normalizeTag(addValue);
        const allowEmpty = tagSuggestPinned;

        if (!needle) {
            if (!allowEmpty) return [];
            return [...candidates].sort((a, b) => a.localeCompare(b));
            // .slice(0, 10);
        }

        return (
            candidates
                .map((t) => ({ tag: t, score: rankTag(t, needle) }))
                .filter((x) => x.score < 999)
                .sort((a, b) => a.score - b.score || a.tag.localeCompare(b.tag))
                // .slice(0, 10)
                .map((x) => x.tag)
        );
    }, [addOpen, allTags, currentTags, addValue, tagSuggestPinned]);

    const showTagDropdown =
        tagSuggestOpen && (allTagsLoading || tagSuggestions.length > 0);

    useEffect(() => {
        if (!tagSuggestOpen) return;
        setTagSuggestIndex((i) =>
            Math.max(NO_SUGGESTION, Math.min(i, tagSuggestions.length - 1)),
        );
    }, [tagSuggestOpen, tagSuggestions.length]);

    // click outside closes suggestions
    useEffect(() => {
        if (!addOpen) return;

        const onMouseDown = (e: MouseEvent) => {
            const root = addEditorRef.current;
            if (!root) return;
            if (!root.contains(e.target as Node)) {
                setTagSuggestOpen(false);
                setTagSuggestPinned(false);
            }
        };

        document.addEventListener("mousedown", onMouseDown);
        return () => document.removeEventListener("mousedown", onMouseDown);
    }, [addOpen]);

    const toggleSuggestions = useCallback(async () => {
        const hasNeedle = normalizeTag(addValue).length > 0;

        if (tagSuggestDisabled) {
            setTagSuggestDisabled(false);

            if (tagSuggestPinned || hasNeedle) {
                await ensureAllTagsLoaded();
                setTagSuggestIndex(NO_SUGGESTION);
                setTagSuggestOpen(true);
            } else {
                setTagSuggestOpen(false);
            }
            return;
        }

        if (hasNeedle && !tagSuggestPinned) {
            setTagSuggestDisabled(true);
            setTagSuggestOpen(false);
            return;
        }

        const nextPinned = !tagSuggestPinned;
        setTagSuggestPinned(nextPinned);

        if (nextPinned) {
            await ensureAllTagsLoaded();
            setTagSuggestIndex(NO_SUGGESTION);
            setTagSuggestOpen(true);
        } else {
            setTagSuggestOpen(hasNeedle && !tagSuggestDisabled);
        }
    }, [addValue, tagSuggestDisabled, tagSuggestPinned, ensureAllTagsLoaded]);

    const onAddValueChange = useCallback(
        (value: string) => {
            setAddValue(value);
            setTagSuggestIndex(NO_SUGGESTION);

            const hasNeedle = normalizeTag(value).length > 0;

            if (tagSuggestDisabled) {
                setTagSuggestOpen(false);
                return;
            }

            if (hasNeedle) {
                setTagSuggestOpen(true);
            } else {
                setTagSuggestOpen(tagSuggestPinned);
            }
        },
        [tagSuggestDisabled, tagSuggestPinned],
    );

    const onAddInputFocusOrClick = useCallback(() => {
        if (tagSuggestDisabled) return;

        const hasNeedle = normalizeTag(addValue).length > 0;
        if (hasNeedle || tagSuggestPinned) setTagSuggestOpen(true);
    }, [tagSuggestDisabled, addValue, tagSuggestPinned]);

    const onAddInputKeyDown = useCallback(
        async (key: string) => {
            if (key === "ArrowDown") {
                if (tagSuggestions.length === 0) return;
                setTagSuggestOpen(true);
                setTagSuggestIndex((i) =>
                    Math.min(i + 1, tagSuggestions.length - 1),
                );
                return;
            }

            if (key === "ArrowUp") {
                if (tagSuggestions.length === 0) return;
                setTagSuggestOpen(true);
                setTagSuggestIndex((i) => Math.max(i - 1, NO_SUGGESTION));
                return;
            }

            if (key === "Enter") {
                const chosen =
                    tagSuggestOpen && tagSuggestions[tagSuggestIndex]
                        ? tagSuggestions[tagSuggestIndex]
                        : undefined;

                await addTagToSelected(chosen);
                return;
            }

            if (key === "Escape") {
                closeAddEditor();
            }
        },
        [
            addTagToSelected,
            closeAddEditor,
            tagSuggestions,
            tagSuggestIndex,
            tagSuggestOpen,
        ],
    );

    return {
        tagMutating,
        tagMutateError,
        tagMutateInfo,

        addOpen,
        addValue,
        addInputRef,
        addEditorRef,

        allTagsLoading,
        tagSuggestOpen,
        tagSuggestPinned,
        tagSuggestIndex,
        tagSuggestDisabled,

        tagSuggestions,
        showTagDropdown,

        openAddEditor,
        closeAddEditor,

        removeTagFromSelected,
        addTagToSelected,

        toggleSuggestions,

        onAddValueChange,
        onAddInputFocusOrClick,
        onAddInputKeyDown,

        setTagSuggestIndex,
    };
}
