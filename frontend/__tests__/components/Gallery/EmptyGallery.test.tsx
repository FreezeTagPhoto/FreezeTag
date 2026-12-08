/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import EmptyGallery from "@/components/Gallery/EmptyGallery/EmptyGallery";

describe("EmptyGallery", () => {
    it("points to the upload page when the library is empty", () => {
        render(
            <EmptyGallery searchTerm="" onClearSearch={jest.fn()} canUpload />,
        );
        expect(screen.getByText("No photos yet")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Upload photos" }),
        ).toHaveAttribute("href", "/upload");
    });

    it("hides the upload link from users who can't upload", () => {
        render(
            <EmptyGallery
                searchTerm=""
                onClearSearch={jest.fn()}
                canUpload={false}
            />,
        );
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("offers to clear a search with no results", () => {
        const onClear = jest.fn();
        render(
            <EmptyGallery
                searchTerm="cats"
                onClearSearch={onClear}
                canUpload
            />,
        );
        expect(
            screen.getByText("No photos match your search"),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
        expect(onClear).toHaveBeenCalled();
    });
});
