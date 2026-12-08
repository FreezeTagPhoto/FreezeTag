import Link from "next/link";
import { ImagePlus, SearchX } from "lucide-react";
import styles from "./EmptyGallery.module.css";

export type EmptyGalleryProps = {
    // The current search text; empty means the whole library is empty
    searchTerm: string;
    onClearSearch: () => void;
    canUpload: boolean;
};

export default function EmptyGallery({
    searchTerm,
    onClearSearch,
    canUpload,
}: EmptyGalleryProps) {
    if (searchTerm.trim() !== "") {
        return (
            <div className={styles.empty}>
                <SearchX className={styles.icon} aria-hidden />
                <p className={styles.title}>No photos match your search</p>
                <button
                    type="button"
                    className={styles.action}
                    onClick={onClearSearch}
                >
                    Clear search
                </button>
            </div>
        );
    }

    return (
        <div className={styles.empty}>
            <ImagePlus className={styles.icon} aria-hidden />
            <p className={styles.title}>No photos yet</p>
            {canUpload ? (
                <>
                    <p className={styles.subtle}>
                        Upload some photos to start tagging and searching.
                    </p>
                    <Link href="/upload" className={styles.action}>
                        Upload photos
                    </Link>
                </>
            ) : (
                <p className={styles.subtle}>
                    Photos shared with you will show up here.
                </p>
            )}
        </div>
    );
}
