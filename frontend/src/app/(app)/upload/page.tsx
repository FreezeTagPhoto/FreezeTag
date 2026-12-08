"use client";
import MassTaggingGallery from "@/components/Gallery/MassTaggingGallery/MassTaggingGallery";
import FileUploadButton from "@/components/UI/FileUploadButton/FileUploadButton";
import { useState, useEffect } from "react";
import styles from "./page.module.css";
import TagChangeButton from "@/components/UI/TagChangeButton/TagChangeButton";
import JobsHandler from "@/api/jobs/jobshandler";
import ProgressBar from "@/components/UI/ProgressBar/ProgressBar";
import FreezeTagSet from "@/common/freezetag/freezetagset";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";

const POLLING_DELAY = 500; // 0.5 seconds, in milliseconds

export default function Home() {
    const [ids, setIds] = useState<number[]>([]);
    const [jobId, setJobId] = useState<string>("");
    const [progress, setProgress] = useState<number>(-1);
    const [error, setError] = useState<string | null>(null);

    const job_id_callback = (newJobId: string) => {
        setError(null);
        setJobId(newJobId);
    };

    useEffect(() => {
        if (jobId == "") {
            return;
        }
        const interval_id = setInterval(async () => {
            const result = await JobsHandler(jobId);
            if (!result.ok) {
                setError(
                    `Couldn't check upload progress: ${result.error.message}`,
                );
                return;
            }
            if (!result.value.ok) {
                setProgress(result.value.error);
                return;
            }
            const image_map = result.value.value;
            const image_ids = [];
            const failures: string[] = [];
            for (const [key, image] of image_map) {
                if (image.ok) {
                    image_ids.push(image.value);
                } else {
                    failures.push(key);
                }
            }
            clearInterval(interval_id);
            setJobId("");
            setProgress(-1);
            setIds(image_ids);
            if (failures.length > 0) {
                const count =
                    failures.length === 1
                        ? "1 file"
                        : `${failures.length} files`;
                setError(
                    `${count} couldn't be uploaded: ${failures.join(", ")}. See the Jobs page for details.`,
                );
            }
        }, POLLING_DELAY);
        return () => clearInterval(interval_id);
    }, [jobId]);

    const [selectedIds, setSelectedIds] = useState<FreezeTagSet<number>>(
        new FreezeTagSet(),
    );

    return (
        <div className={ids.length > 0 ? styles.page : styles.pageEmpty}>
            <div className={ids.length > 0 ? styles.toolbar : styles.none}>
                <FileUploadButton
                    job_id_callback={job_id_callback}
                    disabled={!!jobId}
                />
                {error && (
                    <ErrorMessage className={styles.upload_error}>
                        {error}
                    </ErrorMessage>
                )}
            </div>

            {progress > 0 && (
                <div className={styles.viewerBackdrop}>
                    <div className={styles.progress_bar_modal}>
                        <label className={styles.progress_label}>
                            <p>Upload Processing</p>
                            <ProgressBar
                                progress={progress}
                                className={styles.progress_bar}
                            />
                            <p>It is safe to leave the page.</p>
                        </label>
                    </div>
                </div>
            )}

            {ids.length > 0 && (
                <div className={styles.gallery_tags_container}>
                    <div className={styles.gallery_select_container}>
                        <div className={styles.select_container}>
                            <button
                                type="button"
                                className={styles.select_button}
                                onClick={() =>
                                    setSelectedIds(new FreezeTagSet(ids))
                                }
                            >
                                Select All
                            </button>
                            <button
                                type="button"
                                className={styles.select_button}
                                onClick={() =>
                                    setSelectedIds(new FreezeTagSet())
                                }
                            >
                                Deselect All
                            </button>
                        </div>
                        <div className={styles.gallery}>
                            <MassTaggingGallery
                                image_ids={ids}
                                selectedIds={selectedIds}
                                onChange={(id) => {
                                    setSelectedIds(selectedIds.toggle(id));
                                }}
                            />
                        </div>
                    </div>
                    <div className={styles.tag_change_container}>
                        <TagChangeButton image_ids={selectedIds} />
                    </div>
                </div>
            )}
        </div>
    );
}
