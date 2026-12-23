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
})
