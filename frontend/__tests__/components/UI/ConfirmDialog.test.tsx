/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
    useConfirm,
    ConfirmOptions,
} from "@/components/UI/ConfirmDialog/ConfirmDialog";

let ask: (o: ConfirmOptions) => Promise<boolean>;

function Harness() {
    const [confirm, dialog] = useConfirm();
    ask = confirm;
    return <>{dialog}</>;
}

const opts: ConfirmOptions = {
    title: "Delete photo?",
    message: "This cannot be undone.",
    confirmLabel: "Delete",
    danger: true,
};

describe("useConfirm", () => {
    it("shows nothing until asked", () => {
        render(<Harness />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("resolves true when confirmed and closes", async () => {
        render(<Harness />);
        let answer!: Promise<boolean>;
        act(() => {
            answer = ask(opts);
        });
        expect(screen.getByRole("dialog")).toHaveTextContent(
            "This cannot be undone.",
        );
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        await expect(answer).resolves.toBe(true);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("resolves false on cancel or Escape", async () => {
        render(<Harness />);
        let answer!: Promise<boolean>;
        act(() => {
            answer = ask(opts);
        });
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        await expect(answer).resolves.toBe(false);

        act(() => {
            answer = ask(opts);
        });
        fireEvent.keyDown(window, { key: "Escape" });
        await expect(answer).resolves.toBe(false);
    });

    it("cancels an earlier question when a new one is asked", async () => {
        render(<Harness />);
        let first!: Promise<boolean>;
        act(() => {
            first = ask(opts);
        });
        act(() => {
            void ask({ ...opts, title: "Second?" });
        });
        await expect(first).resolves.toBe(false);
        expect(screen.getByRole("dialog")).toHaveAccessibleName("Second?");
    });
});
