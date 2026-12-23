/**
 * @jest-environment jsdom
 */

import { DiffDOM } from "../dist/index"

describe("issue regressions", () => {
    it("diffs and applies multiline quoted attribute values (issue #127)", () => {
        const dd = new DiffDOM()
        const samples = [
            `<div data-interchange="[/some/link, (default)],
                                [/some/other/link, (medium)]">
</div>`,
            `<div data-interchange="
        [/some/link, (default)],
                                [/some/other/link, (medium)]">
</div>`,
        ]

        for (const html of samples) {
            const diffs = dd.diff("<div></div>", html)
            const target = document.createElement("div")
            dd.apply(target, diffs)

            const expectedWrapper = document.createElement("div")
            expectedWrapper.innerHTML = html
            const expected = expectedWrapper.firstElementChild

            expect(target.isEqualNode(expected)).toBe(true)
            expect(Array.from(target.attributes).map((a) => a.name)).toEqual([
                "data-interchange",
            ])
        }
    })

    it("diffs and applies changes to the second of two adjacent text nodes (issue #138)", () => {
        const dd = new DiffDOM({ debug: true, diffcap: 500 })

        const from = document.createElement("div")
        from.appendChild(document.createTextNode("{text_1}"))
        from.appendChild(document.createTextNode("{text_2}"))
        const original = from.cloneNode(true)

        const to = document.createElement("div")
        to.appendChild(document.createTextNode("{text_1}"))
        to.appendChild(document.createTextNode("updated"))

        const diffs = dd.diff(from, to)
        expect(diffs.length).toBeGreaterThan(0)
        expect(diffs).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    action: "modifyTextElement",
                    route: [1],
                    oldValue: "{text_2}",
                    newValue: "updated",
                }),
            ]),
        )

        dd.apply(from, diffs)
        expect(from.isEqualNode(to)).toBe(true)

        dd.undo(from, diffs)
        expect(from.isEqualNode(original)).toBe(true)
    })

    it("throws instead of hanging when preVirtualDiffApply skips all virtual updates (issue #135)", () => {
        // Before the non-convergence guard, this combination made findDiffs()
        // loop forever (synchronously freezing the event loop), because
        // skipping the virtual updates meant t1 could never converge to t2.
        const dd = new DiffDOM({
            preVirtualDiffApply: () => true,
        })
        const from = '<div class="a"><p>one</p></div>'
        const to = '<div class="b"><p>two</p><span>extra</span></div>'

        expect(() => dd.diff(from, to)).toThrow(
            /did not converge[\s\S]*preVirtualDiffApply/,
        )
    })

    it("throws instead of hanging when preVirtualDiffApply keeps skipping a diff needed for convergence (issue #135)", () => {
        // This mirrors the issue's scenario: the hook skips the virtual update
        // on the container node, so the diff can never converge and
        // findDiffs() used to loop forever (synchronously freezing the event
        // loop, since diffcap is only checked when debug is true).
        const dd = new DiffDOM({
            preVirtualDiffApply: (info) =>
                Boolean(
                    info.node &&
                        info.node.nodeName === "DIV" &&
                        info.diff.action === "modifyAttribute",
                ),
        })
        const from = '<div class="a"><p>one</p></div>'
        const to = '<div class="b"><span>two</span></div>'

        expect(() => dd.diff(from, to)).toThrow(
            /did not converge[\s\S]*preVirtualDiffApply/,
        )
    })

    it("lets preDiffApply skip DOM updates without affecting diffing", () => {
        const dd = new DiffDOM({
            preDiffApply: (info) => info.diff.action === "modifyAttribute",
        })
        const from = '<div class="a"><p>one</p></div>'
        const to = '<div class="b"><p>two</p></div>'

        const diffs = dd.diff(from, to)
        expect(diffs.length).toBe(2)

        const target = document.createElement("div")
        target.className = "a"
        target.innerHTML = "<p>one</p>"
        dd.apply(target, diffs)
        // The skipped attribute update is not applied, the text update is.
        expect(target.className).toBe("a")
        expect(target.firstElementChild.textContent).toBe("two")
    })
})
