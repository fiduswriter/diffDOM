/**
 * @jest-environment jsdom
 */

import { DiffDOM } from "../dist/index"

describe("postDiffApply hook", () => {
    it("provides the newly created node for addElement, addTextElement and replaceElement (issue #136)", () => {
        const calls = []
        const dd = new DiffDOM({
            postDiffApply: (info) => {
                calls.push({
                    action: info.diff.action,
                    newNode: info.newNode,
                })
            },
        })

        const from = document.createElement("div")
        from.innerHTML = "<p>one</p><b>replace</b>"
        const to = document.createElement("div")
        to.innerHTML = "<p>one</p><i>replaced</i><span>added</span>text"

        const diffs = dd.diff(from, to)
        dd.apply(from, diffs)

        const replaceCall = calls.find(
            (call) => call.action === "replaceElement",
        )
        expect(replaceCall.newNode.nodeName).toBe("I")
        expect(replaceCall.newNode.textContent).toBe("replaced")

        const addElementCall = calls.find(
            (call) => call.action === "addElement",
        )
        expect(addElementCall.newNode.nodeName).toBe("SPAN")
        expect(addElementCall.newNode.textContent).toBe("added")

        const addTextCall = calls.find(
            (call) => call.action === "addTextElement",
        )
        expect(addTextCall.newNode.nodeType).toBe(3)
        expect(addTextCall.newNode.data).toBe("text")

        expect(from.isEqualNode(to)).toBe(true)
    })

    it("allows attaching event listeners to added and replaced nodes", () => {
        const clicked = []
        const dd = new DiffDOM({
            postDiffApply: (info) => {
                if (info.newNode && info.newNode.nodeType === 1) {
                    info.newNode.addEventListener("click", (event) => {
                        clicked.push(event.currentTarget.textContent)
                    })
                }
            },
        })

        const target = document.createElement("div")
        target.innerHTML = "<span>old</span>"
        const expected = document.createElement("div")
        expected.innerHTML = "<button>new</button>"

        const diffs = dd.diff(target, expected)
        dd.apply(target, diffs)

        const button = target.querySelector("button")
        expect(button.textContent).toBe("new")
        button.click()
        expect(clicked).toEqual(["new"])
    })
})
