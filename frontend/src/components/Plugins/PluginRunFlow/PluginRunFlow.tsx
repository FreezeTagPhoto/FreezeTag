import { useState } from "react";
import { useRouter } from "next/navigation";
import ManualRunMenu from "@/components/Plugins/ManualRunMenu/ManualRunMenu";
import FormPanel from "@/components/Plugins/FormPanel/FormPanel";
import Dialog from "@/components/UI/Dialog/Dialog";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";
import PluginRunner from "@/api/plugins/pluginrunner";
import { pluginImageArg, requestPluginForm } from "@/common/plugins/pluginform";

// What the flow shows after a plugin is picked
type RunState =
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "form"; form: string; plugin: string; hook: string };

export type PluginRunFlowProps = {
    // Whether the "pick a plugin" menu is showing
    open: boolean;
    onClose: () => void;
    imageIds: number[];
};

/**
 * The whole "run a plugin on these images" flow: pick a plugin, then either
 * start it and go to the jobs page, or wait for its form and show it.
 */
export default function PluginRunFlow({
    open,
    onClose,
    imageIds,
}: PluginRunFlowProps) {
    const router = useRouter();
    const [runState, setRunState] = useState<RunState | null>(null);

    const onPluginChosen = async (
        plugin: string,
        hook: string,
        hookSignature: string,
        hookType: string,
        formReceiveHook?: string,
    ) => {
        onClose();
        const imageArg = pluginImageArg(hookSignature, imageIds);

        if (hookType !== "generate_form") {
            const res = await PluginRunner(plugin, hook, imageArg);
            if (res.ok) {
                router.replace("/jobs");
            } else {
                setRunState({
                    kind: "error",
                    message: `Couldn't start plugin: ${res.error.message}`,
                });
            }
            return;
        }

        if (!formReceiveHook) {
            setRunState({
                kind: "error",
                message: "This plugin has no hook to send the form to.",
            });
            return;
        }

        setRunState({ kind: "loading" });
        const res = await requestPluginForm(plugin, hook, imageArg);
        setRunState(
            res.ok
                ? {
                      kind: "form",
                      form: res.value,
                      plugin,
                      hook: formReceiveHook,
                  }
                : { kind: "error", message: res.error },
        );
    };

    return (
        <>
            {open && (
                <ManualRunMenu
                    onClose={onClose}
                    onPluginChosen={onPluginChosen}
                    multipleImages={imageIds.length > 1}
                />
            )}
            {runState?.kind === "form" && (
                <FormPanel
                    onClose={() => setRunState(null)}
                    onFormSubmit={() => {
                        setRunState(null);
                        router.replace("/jobs");
                    }}
                    formString={runState.form}
                    plugin={runState.plugin}
                    hook={runState.hook}
                />
            )}
            <Dialog
                open={
                    runState?.kind === "loading" || runState?.kind === "error"
                }
                onClose={() => setRunState(null)}
                title={
                    runState?.kind === "error"
                        ? "Plugin didn't run"
                        : "Running plugin"
                }
                size="sm"
            >
                {runState?.kind === "error" ? (
                    <ErrorMessage>{runState.message}</ErrorMessage>
                ) : (
                    <p>Waiting for the plugin to send its form…</p>
                )}
            </Dialog>
        </>
    );
}
