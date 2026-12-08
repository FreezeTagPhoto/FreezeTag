import { useEffect, useState } from "react";
import styles from "./FormPanel.module.css";
import FormDataPluginRunner from "@/api/plugins/formdatapluginrunner";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";

export type FormPanelProps = {
    formString: string;
    plugin: string;
    hook: string;
    onClose: () => void;
    onFormSubmit: () => void;
    // Waiting for the plugin to send its form
    loading?: boolean;
    // Why there is no form to show
    error?: string | null;
};

export default function FormPanel({
    formString,
    plugin,
    hook,
    onClose,
    onFormSubmit,
    loading = false,
    error = null,
}: FormPanelProps) {
    const [processedString, setProcessedString] = useState<string>("");

    useEffect(() => {
        const formTagLen = "<form>".length;
        const formCloseTagLen = "</form>".length;
        const lastIndex = formString.length - formCloseTagLen;

        setProcessedString(formString.substring(formTagLen, lastIndex));
    }, [formString]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    const onSubmit = (e: FormData) => {
        FormDataPluginRunner(plugin, hook, e);
        onFormSubmit();
    };

    return (
        <div className={styles.viewerBackdrop} onClick={() => onClose()}>
            <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
                <header className={styles.header}>
                    <h1 className={styles.h1}>Complete Form</h1>
                </header>
                {error ? (
                    <ErrorMessage>{error}</ErrorMessage>
                ) : loading ? (
                    <p>Waiting for the plugin to send its form…</p>
                ) : (
                    <form
                        action={onSubmit}
                        dangerouslySetInnerHTML={{ __html: processedString }}
                    ></form>
                )}
            </div>
        </div>
    );
}
