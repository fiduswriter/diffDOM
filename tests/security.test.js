/**
 * @jest-environment jsdom
 */

import { DiffDOM, stringToObj } from "../dist/index"

// Generous enough to avoid CI flakes for linear parsing (which takes only a few
// milliseconds), while still failing quickly on superlinear regex backtracking.
const MAX_PARSE_MS = 1000
const JEST_TIMEOUT_MS = 15000

const measure = (fn) => {
    const start = Date.now()
    fn()
    return Date.now() - start
}

describe("string parsing safety", () => {
    it("parses quoted, unquoted, boolean, and adjacent attributes", () => {
        expect(
            stringToObj(
                '<div class="a > b" id=main data-count=42 disabled><span>Hello &amp; bye</span><!--note--></div>',
            ),
        ).toEqual({
            nodeName: "DIV",
            attributes: {
                class: "a > b",
                id: "main",
                "data-count": "42",
                disabled: "",
            },
            childNodes: [
                {
                    nodeName: "SPAN",
                    attributes: {},
                    childNodes: [{ nodeName: "#text", data: "Hello & bye" }],
                },
                { nodeName: "#comment", data: "note" },
            ],
        })

        expect(
            stringToObj(
                "<a href=http://example.com?a=1 title='x'y=\"z\">link</a>",
            ),
        ).toEqual({
            nodeName: "A",
            attributes: {
                href: "http://example.com?a=1",
                title: "x",
                y: "z",
            },
            childNodes: [{ nodeName: "#text", data: "link" }],
        })

        expect(
            stringToObj(
                '<svg viewBox="0 0 10 10"><rect width=5 height=5 /></svg>',
            ),
        ).toEqual({
            nodeName: "svg",
            attributes: { viewBox: "0 0 10 10" },
            childNodes: [
                {
                    nodeName: "rect",
                    attributes: { width: "5", height: "5" },
                },
            ],
        })
    })

    it("diffs, applies, and undoes string changes with special attribute values", () => {
        const from = `<div title="a > b" data-x='1' disabled><span>one</span></div>`
        const to = `<div title="c < d" data-x='2' data-y=http://example.com><span>two</span><br/></div>`
        const dd = new DiffDOM({ debug: true, diffcap: 500 })
        const outer1 = document.createElement("div")
        const outer2 = document.createElement("div")
        outer1.innerHTML = from
        outer2.innerHTML = to

        const diffs = dd.diff(from, to)
        expect(diffs.length).toBeGreaterThan(0)

        const patched = outer1.firstElementChild.cloneNode(true)
        dd.apply(patched, diffs)
        expect(patched.isEqualNode(outer2.firstElementChild)).toBe(true)

        dd.undo(patched, diffs)
        expect(patched.isEqualNode(outer1.firstElementChild)).toBe(true)
    })

    it(
        "handles the reported quotation mark PoC in linear time",
        () => {
            const elapsed = measure(() => {
                for (const n of [36, 38, 40]) {
                    const html = "<a " + '"'.repeat(n) + "x"
                    stringToObj(html)
                }
            })
            expect(elapsed).toBeLessThan(MAX_PARSE_MS)

            const dd = new DiffDOM()
            const diffElapsed = measure(() => {
                try {
                    dd.diff("<a " + '"'.repeat(40) + "x", "<p>ok</p>")
                } catch (e) {
                    // Malformed HTML without a root element may throw in diff();
                    // what matters here is that it returns promptly.
                }
            })
            expect(diffElapsed).toBeLessThan(MAX_PARSE_MS)
        },
        JEST_TIMEOUT_MS,
    )

    it(
        "handles long runs of spaces in unclosed tags in linear time",
        () => {
            expect(
                measure(() => stringToObj("<a " + " ".repeat(3000))),
            ).toBeLessThan(MAX_PARSE_MS)
            expect(
                measure(() => stringToObj("<" + " ".repeat(50000))),
            ).toBeLessThan(MAX_PARSE_MS)
            expect(
                measure(() => stringToObj("<a" + " /".repeat(20000))),
            ).toBeLessThan(MAX_PARSE_MS)
        },
        JEST_TIMEOUT_MS,
    )

    it(
        "does not rescan repeated tag prefixes or unclosed quotes",
        () => {
            expect(
                measure(() => stringToObj("<a ".repeat(20000))),
            ).toBeLessThan(MAX_PARSE_MS)
            const oneBigTag = stringToObj("<a ".repeat(10000) + ">")
            expect(oneBigTag.nodeName).toBe("A")
            expect(
                measure(() => stringToObj("<a " + "\"'".repeat(50000) + "x")),
            ).toBeLessThan(MAX_PARSE_MS)
            expect(
                measure(() => stringToObj("<!--".repeat(25000))),
            ).toBeLessThan(MAX_PARSE_MS)
            expect(
                measure(() => stringToObj('<a title="' + "<b>".repeat(20000))),
            ).toBeLessThan(MAX_PARSE_MS)
        },
        JEST_TIMEOUT_MS,
    )

    it(
        "parses pathological attribute sequences in closed tags in linear time",
        () => {
            let result
            const elapsed1 = measure(() => {
                result = stringToObj("<a " + "x".repeat(50000) + '"" />')
            })
            expect(elapsed1).toBeLessThan(MAX_PARSE_MS)
            expect(result.nodeName).toBe("A")

            const elapsed2 = measure(() => {
                result = stringToObj("<a " + 'a="b"'.repeat(10000) + ">")
            })
            expect(elapsed2).toBeLessThan(MAX_PARSE_MS)
            expect(result.attributes.a).toBe("b")
        },
        JEST_TIMEOUT_MS,
    )

    it(
        "diffs large valid quoted attributes quickly",
        () => {
            const html = '<div title="' + "'>< ".repeat(20000) + '">hello</div>'
            const dd = new DiffDOM()
            let diffs
            const elapsed = measure(() => {
                diffs = dd.diff(html, html)
            })
            expect(elapsed).toBeLessThan(MAX_PARSE_MS)
            expect(diffs).toEqual([])
        },
        JEST_TIMEOUT_MS,
    )
})
