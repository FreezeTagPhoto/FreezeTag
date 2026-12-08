/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";

describe("ErrorMessage", () => {
    it("renders its message as an alert", () => {
        render(<ErrorMessage>Upload failed: disk full</ErrorMessage>);
        expect(screen.getByRole("alert")).toHaveTextContent(
            "Upload failed: disk full",
        );
    });

    it("uses the banner style by default and inline when asked", () => {
        const { rerender } = render(<ErrorMessage>oops</ErrorMessage>);
        expect(screen.getByRole("alert")).toHaveClass("banner");

        rerender(<ErrorMessage variant="inline">oops</ErrorMessage>);
        expect(screen.getByRole("alert")).toHaveClass("inline");
        expect(screen.getByRole("alert")).not.toHaveClass("banner");
    });

    it("adds an extra class for spacing", () => {
        render(<ErrorMessage className="spaced">oops</ErrorMessage>);
        expect(screen.getByRole("alert")).toHaveClass("banner", "spaced");
    });
});
