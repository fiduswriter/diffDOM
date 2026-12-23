/**
 * @jest-environment node
 */

import { JSDOM } from "jsdom"
import { DiffDOM, nodeToObj } from "../dist/index"

describe("DOM environments without browser globals", () => {
    it("runs in a Node environment without window, document or Element globals", () => {
        expect(typeof window).toBe("undefined")
        expect(typeof document).toBe("undefined")
        expect(typeof Element).toBe("undefined")
    })

    it("diffs, applies and undoes jsdom elements without global Element (issue #137)", () => {
        const dom = new JSDOM("<!DOCTYPE html>")
        const doc = dom.window.document

        const from = doc.createElement("div")
        from.innerHTML = '<p class="a">hello</p><span>keep</span>'
        const expectedFrom = from.cloneNode(true)

        const to = doc.createElement("div")
        to.innerHTML =
            '<p class="b">hi there</p><span>keep</span><input type="checkbox">'
        to.querySelector("input").checked = true

        const dd = new DiffDOM({ document: doc })
        const diffs = dd.diff(from, to)
        expect(diffs.length).toBeGreaterThan(0)

        // diff() must not mutate the input DOM nodes with virtual-tree markers.
        expect(from.outerHTML).toBe(expectedFrom.outerHTML)
        expect(from.outerDone).toBeUndefined()
        expect(from.firstElementChild.innerDone).toBeUndefined()

        const target = from.cloneNode(true)
        dd.apply(target, diffs)
        expect(target.isEqualNode(to)).toBe(true)

        dd.undo(target, diffs)
        expect(target.isEqualNode(expectedFrom)).toBe(true)
    })

    it("falls back to the target tree's ownerDocument when document option is unset", () => {
        const dom = new JSDOM("<!DOCTYPE html>")
        const doc = dom.window.document

        const from = doc.createElement("div")
        from.innerHTML = "<p>one</p>"
        const to = doc.createElement("div")
        to.innerHTML = "<p>two</p><section><b>added text</b></section>"

        const dd = new DiffDOM()
        const target = from.cloneNode(true)
        const diffs = dd.diff(from, to)
        dd.apply(target, diffs)
        expect(target.isEqualNode(to)).toBe(true)

        dd.undo(target, diffs)
        expect(target.isEqualNode(from)).toBe(true)
    })

    it("works on documents without defaultView (createHTMLDocument and DOMParser)", () => {
        const dom = new JSDOM("<!DOCTYPE html>")
        const implDoc =
            dom.window.document.implementation.createHTMLDocument("detached")
        expect(implDoc.defaultView).toBeNull()

        const a = implDoc.createElement("div")
        a.innerHTML = '<p title="x">hello</p><!--old-->'
        const aOriginal = a.cloneNode(true)
        const b = implDoc.createElement("div")
        b.innerHTML =
            '<p title="y">changed</p><span>new</span><input type="text" value="v">'
        b.querySelector("input").value = "live value"

        for (const simplifiedElementCheck of [false, true]) {
            const objA = nodeToObj(a, {
                valueDiffing: true,
                simplifiedElementCheck,
            })
            expect(objA.childNodes[0].childNodes[0].data).toBe("hello")

            const dd = new DiffDOM({
                document: implDoc,
                simplifiedElementCheck,
            })
            const diffs = dd.diff(a, b)
            expect(diffs.length).toBeGreaterThan(0)
            dd.apply(a, diffs)
            expect(a.isEqualNode(b)).toBe(true)
            expect(a.querySelector("input").value).toBe("live value")

            dd.undo(a, diffs)
            expect(a.isEqualNode(aOriginal)).toBe(true)
        }

        const parser = new dom.window.DOMParser()
        const parsed1 = parser.parseFromString(
            "<body><div><p>one</p></div></body>",
            "text/html",
        )
        const parsed2 = parser.parseFromString(
            "<body><div><p>two</p><br></div></body>",
            "text/html",
        )
        expect(parsed1.defaultView).toBeNull()
        const el1 = parsed1.body.firstElementChild
        const el2 = parsed2.body.firstElementChild
        const dd = new DiffDOM({ document: parsed1 })
        const diffs = dd.diff(el1, el2)
        dd.apply(el1, diffs)
        expect(el1.isEqualNode(el2)).toBe(true)
    })

    it("handles adopted cross-realm nodes whose prototype is from another window (issue #133)", () => {
        const domA = new JSDOM("<!DOCTYPE html>")
        const domB = new JSDOM("<!DOCTYPE html>")
        const docB = domB.window.document

        const inputA = domA.window.document.createElement("input")
        inputA.type = "checkbox"
        inputA.checked = true
        inputA.value = "from A"

        docB.adoptNode(inputA)
        expect(inputA.ownerDocument).toBe(docB)
        // Like Chrome's adoptNode(), the prototype stays in the creation realm.
        expect(inputA instanceof domB.window.Element).toBe(false)

        for (const simplifiedElementCheck of [false, true]) {
            const objA = nodeToObj(inputA, {
                valueDiffing: true,
                simplifiedElementCheck,
            })
            expect(objA.checked).toBe(true)
        }

        const inputB = docB.createElement("input")
        inputB.type = "checkbox"
        inputB.checked = false
        inputB.value = "from B"

        const dd = new DiffDOM({ document: docB, valueDiffing: true })
        const diffs = dd.diff(inputA, inputB)
        expect(diffs.length).toBeGreaterThan(0)
        dd.apply(inputA, diffs)
        expect(inputA.checked).toBe(inputB.checked)

        const textA = domA.window.document.createElement("input")
        textA.type = "text"
        textA.value = "typed A"
        docB.adoptNode(textA)
        expect(textA instanceof domB.window.Element).toBe(false)
        expect(
            nodeToObj(textA, {
                valueDiffing: true,
                simplifiedElementCheck: false,
            }).value,
        ).toBe("typed A")

        const textB = docB.createElement("input")
        textB.type = "text"
        textB.value = "typed B"
        const textDiffs = dd.diff(textA, textB)
        dd.apply(textA, textDiffs)
        expect(textA.value).toBe("typed B")
    })

    it("still diffs plain virtual DOM objects correctly", () => {
        const v1 = {
            nodeName: "DIV",
            attributes: { id: "a" },
            childNodes: [{ nodeName: "#text", data: "a" }],
        }
        const v2 = {
            nodeName: "DIV",
            attributes: { id: "b" },
            childNodes: [{ nodeName: "#text", data: "b" }],
        }
        for (const simplifiedElementCheck of [false, true]) {
            const dd = new DiffDOM({ simplifiedElementCheck })
            const diffs = dd.diff(
                JSON.parse(JSON.stringify(v1)),
                JSON.parse(JSON.stringify(v2)),
            )
            expect(JSON.parse(JSON.stringify(diffs))).toEqual([
                {
                    action: "modifyAttribute",
                    route: [],
                    name: "id",
                    oldValue: "a",
                    newValue: "b",
                },
                {
                    action: "modifyTextElement",
                    route: [0],
                    oldValue: "a",
                    newValue: "b",
                },
            ])
        }
    })
})
