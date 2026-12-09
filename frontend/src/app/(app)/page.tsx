"use client";

import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCheck, X, Puzzle, Trash2 } from "lucide-react";
import SearchHandler from "@/api/query/searchhandler";
import TagGetter from "@/api/tags/taggetter";
import styles from "../page.module.css";
import MainGallery from "@/components/Gallery/MainGallery/MainGallery";
import TopBar from "@/components/TopBar/TopBar";
import { addTagToQuery } from "@/common/search/addtagtoquery";
import TagCounter from "@/api/tags/tagcounter";
import MassTaggingGallery from "@/components/Gallery/MassTaggingGallery/MassTaggingGallery";
import TagChangeButton from "@/components/UI/TagChangeButton/TagChangeButton";
import FileDeleter from "@/api/files/filedeleter";
import FreezeTagSet from "@/common/freezetag/freezetagset";
import { requestErrorToMessage } from "@/api/common/requesterror";
import { UserHasPerm } from "@/api/permissions/permshelpers";
import { UserContext } from "@/components/Auth/AuthGate";
import EmptyGallery from "@/components/Gallery/EmptyGallery/EmptyGallery";
import PluginRunFlow from "@/components/Plugins/PluginRunFlow/PluginRunFlow";
import { useConfirm } from "@/components/UI/ConfirmDialog/ConfirmDialog";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";

type TagInfo = { name: string; count?: number };

function normalizeUserTail(s: string): string {
    return s
        .trim()
        .replace(/^\s*;\s*/, "")
        .replace(/\s*;\s*$/, "")
        .trim();
}

function buildQuery(
    sortBy: string,
    sortOrder: string,
    searchTerm: string,
): string {
    const tail = normalizeUserTail(searchTerm);
    return tail
        ? `sortBy=${sortBy};sortOrder=${sortOrder};${tail}`
        : `sortBy=${sortBy};sortOrder=${sortOrder}`;
}

export default function Home() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [imageIds, setImageIds] = useState<number[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [sortBy, setSortBy] = useState("DateAdded");
    const [sortOrder, setSortOrder] = useState("DESC");

    const [allTags, setAllTags] = useState<string[]>([]);
    const [tagCounts, setTagCounts] = useState<Record<string, number>>({});
    const lastAppliedQRef = useRef<string | null>(null);

    const [refreshNonce, setRefreshNonce] = useState(0);

    const [multiSelect, setMultiSelect] = useState<boolean>(false);
    const [selectedIds, setSelectedIds] = useState<FreezeTagSet<number>>(
        new FreezeTagSet(),
    );
    const [selectingPlugin, setSelectingPlugin] = useState<boolean>(false);

    const currentUser = useContext(UserContext);
    const canUpload = UserHasPerm(currentUser, "write:files");
    const [confirm, confirmDialog] = useConfirm();

    // false until the first search finishes, so the empty state doesn't flash
    const [loaded, setLoaded] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [tagsError, setTagsError] = useState<string | null>(null);
    const [tagCountsError, setTagCountsError] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    useEffect(() => {
        const q = searchParams.get("q");
        if (!q) return;

        if (lastAppliedQRef.current === q) return;
        lastAppliedQRef.current = q;

        setSearchTerm(q);

        router.replace("/", { scroll: false });
    }, [searchParams, router]);

    const query = useMemo(
        () => buildQuery(sortBy, sortOrder, searchTerm),
        [sortBy, sortOrder, searchTerm],
    );

    const reqIdRef = useRef(0);

    // Load images when the query changes (or a refresh is forced, e.g. after delete)
    useEffect(() => {
        let cancelled = false;
        const myReqId = ++reqIdRef.current;

        (async () => {
            const result = await SearchHandler(query);

            if (cancelled) return;
            if (myReqId !== reqIdRef.current) return;

            if (result.ok) {
                setImageIds(result.value);
                setSearchError(null);
            } else {
                setSearchError(`Couldn't load photos: ${result.error.message}`);
            }
            setLoaded(true);
        })();

        return () => {
            cancelled = true;
        };
    }, [query, refreshNonce]);

    // Load all tags for the top bar
    useEffect(() => {
        let cancelled = false;

        (async () => {
            const res = await TagGetter();
            if (cancelled) return;
            if (res.ok) {
                setAllTags(res.value);
            } else {
                setAllTags([]);
                setTagsError(`Couldn't load tags: ${res.error.message}`);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const onTagCreated = (e: Event) => {
            const tag = (e as CustomEvent<{ tag: string }>).detail?.tag;
            if (!tag) return;
            setAllTags((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
            setTagCounts((prev) => ({
                ...prev,
                [tag]: (prev[tag] ?? 0) + 1,
            }));
        };
        window.addEventListener("freezetag:tag-created", onTagCreated);
        return () =>
            window.removeEventListener("freezetag:tag-created", onTagCreated);
    }, []);

    // Load tag counts for the currently visible images
    useEffect(() => {
        let cancelled = false;

        (async () => {
            const counts_result = await TagCounter(query);
            if (cancelled) return;
            if (counts_result.ok) {
                setTagCounts(counts_result.value);
                setTagCountsError(null);
            } else {
                setTagCounts({});
                setTagCountsError(
                    `Couldn't load tag counts: ${counts_result.error.message}`,
                );
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [query, refreshNonce]);

    const deleteSelected = async () => {
        const ids = selectedIds.toArray().filter((id) => id !== 0);
        const count =
            ids.length === 1 ? "this photo" : `these ${ids.length} photos`;
        const confirmed = await confirm({
            title: ids.length === 1 ? "Delete photo?" : "Delete photos?",
            message: `This will permanently delete ${count}.`,
            confirmLabel: "Delete",
            danger: true,
        });
        if (!confirmed) return;

        const results = await Promise.all(
            ids.map(async (id) => ({ id, result: await FileDeleter(id)() })),
        );
        const deleted = new Set(
            results.filter((r) => r.result.ok).map((r) => r.id),
        );
        const failed = results.filter((r) => !r.result.ok);

        // only drop the photos that are really gone; keep failures selected to retry
        setImageIds((prev) => prev.filter((id) => !deleted.has(id)));
        setSelectedIds(new FreezeTagSet(failed.map((r) => r.id)));

        if (failed.length > 0) {
            const first = failed[0].result;
            const reason = first.ok
                ? ""
                : await requestErrorToMessage(first.error);
            setDeleteError(
                `Couldn't delete ${failed.length} of ${ids.length} ${ids.length === 1 ? "photo" : "photos"}: ${reason}`,
            );
        } else {
            setDeleteError(null);
        }
    };

    // Prepare tags for the top bar
    const tagsForTopBar: TagInfo[] = useMemo(
        () => allTags.map((name) => ({ name, count: tagCounts[name] ?? 0 })),
        [allTags, tagCounts],
    );

    return (
        <>
            <TopBar
                searchTerm={searchTerm}
                onSearchTermChange={setSearchTerm}
                sortBy={sortBy}
                onSortByChange={setSortBy}
                sortOrder={sortOrder}
                onSortOrderChange={setSortOrder}
                multiSelect={multiSelect}
                onMultiSelectChange={(value) => {
                    setMultiSelect(value);
                    setSelectedIds(new FreezeTagSet());
                }}
                tags={tagsForTopBar}
            />

            <main
                className={`${styles.main} ${multiSelect ? styles.main_select_mode : ""}`}
            >
                <header className={styles.headerRow}>
                    <div>
                        <h1 className={styles.h1}>
                            {multiSelect ? "Selecting Images" : "Gallery"}
                        </h1>
                        <p className={styles.subtle}>
                            {imageIds.length}{" "}
                            {imageIds.length !== 1 ? "images" : "image"}
                        </p>
                    </div>
                    <div className={styles.pillsRow} />
                </header>

                {tagsError && <ErrorMessage>{tagsError}</ErrorMessage>}
                {tagCountsError && (
                    <ErrorMessage>{tagCountsError}</ErrorMessage>
                )}
                {deleteError && <ErrorMessage>{deleteError}</ErrorMessage>}

                {multiSelect ? (
                    <div className={styles.page}>
                        <div className={styles.gallery_tags_container}>
                            <div className={styles.gallery_select_container}>
                                <div className={styles.select_container}>
                                    <button
                                        type="button"
                                        className={styles.select_button}
                                        onClick={() =>
                                            setSelectedIds(
                                                new FreezeTagSet(imageIds),
                                            )
                                        }
                                    >
                                        <CheckCheck
                                            className={
                                                styles.select_button_icon
                                            }
                                            aria-hidden="true"
                                        />
                                        Select All
                                    </button>
                                    <button
                                        type="button"
                                        className={styles.select_button}
                                        onClick={() =>
                                            setSelectedIds(selectedIds.clear())
                                        }
                                    >
                                        <X
                                            className={
                                                styles.select_button_icon
                                            }
                                            aria-hidden="true"
                                        />
                                        Deselect All
                                    </button>
                                    <button
                                        type="button"
                                        className={`${styles.select_button} ${selectedIds.size() === 0 ? styles.select_button_disable : ""}`}
                                        disabled={selectedIds.size() === 0}
                                        onClick={async () => {
                                            setSelectingPlugin(true);
                                        }}
                                    >
                                        <Puzzle
                                            className={
                                                styles.select_button_icon
                                            }
                                            aria-hidden="true"
                                        />
                                        Run Plugins
                                    </button>
                                    <button
                                        type="button"
                                        className={`${styles.select_button} ${styles.select_button_danger} ${selectedIds.size() === 0 ? styles.select_button_disable : ""}`}
                                        disabled={selectedIds.size() === 0}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            void deleteSelected();
                                        }}
                                    >
                                        <Trash2
                                            className={
                                                styles.select_button_icon
                                            }
                                            aria-hidden="true"
                                        />
                                        Delete Images
                                    </button>
                                </div>
                                <div className={styles.gallery}>
                                    <MassTaggingGallery
                                        image_ids={imageIds}
                                        selectedIds={selectedIds}
                                        onChange={(id) => {
                                            setSelectedIds(
                                                selectedIds.toggle(id),
                                            );
                                        }}
                                    />
                                </div>
                            </div>
                            <div className={styles.tag_change_container}>
                                <TagChangeButton
                                    image_ids={selectedIds}
                                    do_seeding={true}
                                />
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className={styles.main_parent}>
                        {searchError && (
                            <ErrorMessage>{searchError}</ErrorMessage>
                        )}
                        {loaded && !searchError && imageIds.length === 0 && (
                            <EmptyGallery
                                searchTerm={searchTerm}
                                onClearSearch={() => setSearchTerm("")}
                                canUpload={canUpload}
                            />
                        )}
                        <MainGallery
                            image_ids={imageIds}
                            onSearchTag={(tag) =>
                                setSearchTerm((prev) =>
                                    addTagToQuery(prev, tag),
                                )
                            }
                            onDelete={(_deletedId) =>
                                setRefreshNonce((n) => n + 1)
                            }
                        />
                    </div>
                )}

                <PluginRunFlow
                    open={selectingPlugin}
                    onClose={() => setSelectingPlugin(false)}
                    imageIds={selectedIds.toArray()}
                />
                {confirmDialog}
            </main>
        </>
    );
}
