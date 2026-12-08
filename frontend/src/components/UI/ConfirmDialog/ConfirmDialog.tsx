"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import Dialog from "@/components/UI/Dialog/Dialog";
import styles from "./ConfirmDialog.module.css";

export type ConfirmOptions = {
    title: string;
    message: ReactNode;
    confirmLabel?: string;
    // Style the confirm button as destructive (delete, remove, etc.)
    danger?: boolean;
};

/**
 * In-app replacement for window.confirm.
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ title: "Delete?", message: "..." }))) return;
 *   ...
 *   return <>{...}{confirmDialog}</>;
 */
export function useConfirm(): [
    (options: ConfirmOptions) => Promise<boolean>,
    ReactNode,
] {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);
    const resolveRef = useRef<((ok: boolean) => void) | null>(null);

    const confirm = useCallback((next: ConfirmOptions) => {
        // a second confirm while one is open cancels the first
        resolveRef.current?.(false);
        setOptions(next);
        return new Promise<boolean>((resolve) => {
            resolveRef.current = resolve;
        });
    }, []);

    const finish = useCallback((ok: boolean) => {
        resolveRef.current?.(ok);
        resolveRef.current = null;
        setOptions(null);
    }, []);

    const dialog = (
        <Dialog
            open={options !== null}
            onClose={() => finish(false)}
            title={options?.title ?? ""}
            ariaLabel={options?.title}
            size="sm"
            icon={
                options?.danger ? (
                    <AlertTriangle className={styles.warnIcon} />
                ) : undefined
            }
            actions={
                <>
                    <button
                        type="button"
                        className={styles.button}
                        onClick={() => finish(false)}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className={
                            options?.danger ? styles.danger : styles.button
                        }
                        onClick={() => finish(true)}
                        autoFocus
                    >
                        {options?.confirmLabel ?? "Confirm"}
                    </button>
                </>
            }
        >
            <p className={styles.message}>{options?.message}</p>
        </Dialog>
    );

    return [confirm, dialog];
}
