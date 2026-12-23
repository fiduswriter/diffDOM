/**
 * @jest-environment jsdom
 */

import { DiffDOM, stringToObj } from "../dist/index"

// Add all divs to be compared here two by two
const html = `
<form>
  <textarea id="e1">Some text</textarea>
  <textarea id="e2"></textarea>

  <input id="e3" type="text" value="textinput">
  <input id="e4" type="text">

  <input id="e5" type="radio" name="radioset1">
  <input id="e6" type="radio" name="radioset1" checked="checked">

  <input id="e7" type="radio" name="radioset2">
  <input id="e8" type="radio" name="radioset2">

  <input id="e9" type="checkbox" name="checkboxset1">
  <input id="e10" type="checkbox" name="checkboxset1" checked="checked">

  <input id="e11" type="checkbox" name="checkboxset2">
  <input id="e12" type="checkbox" name="checkboxset2">

  <select>
      <option id="e13">Option 1</option>
      <option id="e14" selected="selected">Option 2</option>
  </select>

  <select>
      <option id="e15">Option 3</option>
      <option id="e16">Option 4</option>
  </select>

</form>
`
document.body.innerHTML = html
const dd = new DiffDOM({
    debug: true,
    diffcap: 500,
})

describe("form", () => {
    it("can diff textareas", () => {
        const first = document.getElementById("e1")
        const second = document.getElementById("e2")

        first.removeAttribute("id")
        second.removeAttribute("id")

        const diff1 = dd.diff(first, second)
        expect(diff1).toHaveLength(1)

        first.value = "Some changed text"
        const diff2 = dd.diff(first, second)
        expect(diff2).toHaveLength(1)

        const third = second.cloneNode(true)
        const diff3 = dd.diff(second, third)
        expect(diff3).toHaveLength(0)

        second.value = "Some text"
        const diff4 = dd.diff(second, third)
        expect(diff4).toHaveLength(1)

        const diff5 = dd.diff(first, second)
        expect(diff5).toHaveLength(2)

        second.innerHTML = "Some text"
        const diff6 = dd.diff(first, second)
        dd.apply(first, diff6)
        expect(first.innerHTML).toBe(second.innerHTML)
        const diff7 = dd.diff(first, third)
        dd.apply(first, diff7)
        expect(first.value).toBe(third.value)
        expect(first.innerHTML).toBe(third.innerHTML)
    })

    it("can diff input type = text", () => {
        const first = document.getElementById("e3")
        const second = document.getElementById("e4")
        first.removeAttribute("id")
        second.removeAttribute("id")

        const diff1 = dd.diff(first, second)
        expect(diff1).toHaveLength(1)

        first.value = "textinput changed"
        const diff2 = dd.diff(first, second)
        expect(diff2).toHaveLength(1)

        second.value = "new textinput"
        const diff3 = dd.diff(first, second)
        expect(diff3).toHaveLength(2)

        first.value = "textinput"
        second.value = "textinput"
        const diff4 = dd.diff(first, second)
        expect(diff4).toHaveLength(2)
    })

    it("can diff input type = radio", () => {
        const first = document.getElementById("e5")
        const second = document.getElementById("e6")
        const third = document.getElementById("e7")
        const fourth = document.getElementById("e8")
        first.removeAttribute("id")
        second.removeAttribute("id")
        third.removeAttribute("id")
        fourth.removeAttribute("id")

        const diff1 = dd.diff(first, second)
        expect(diff1).toHaveLength(1)

        first.checked = true
        const diff2 = dd.diff(first, second)
        expect(diff2).toHaveLength(2)

        const diff3 = dd.diff(first, third)
        expect(diff3).toHaveLength(2)

        third.checked = true
        const diff4 = dd.diff(first, third)
        expect(diff4).toHaveLength(1)

        const diff5 = dd.diff(second, fourth)
        expect(diff5).toHaveLength(2)
    })

    it("can diff input type = checkbox", () => {
        const first = document.getElementById("e9")
        const second = document.getElementById("e10")
        const third = document.getElementById("e11")
        const fourth = document.getElementById("e12")
        first.removeAttribute("id")
        second.removeAttribute("id")
        third.removeAttribute("id")
        fourth.removeAttribute("id")

        const diff1 = dd.diff(first, second)
        expect(diff1).toHaveLength(1)

        first.checked = true
        const diff2 = dd.diff(first, second)
        expect(diff2).toHaveLength(1)

        const diff3 = dd.diff(first, third)
        expect(diff3).toHaveLength(2)

        third.checked = true
        const diff4 = dd.diff(first, third)
        expect(diff4).toHaveLength(1)

        const diff5 = dd.diff(second, fourth)
        expect(diff5).toHaveLength(2)
    })

    it("can diff option", () => {
        const first = document.getElementById("e13")
        const second = document.getElementById("e14")
        const third = document.getElementById("e15")
        const fourth = document.getElementById("e16")
        first.removeAttribute("id")
        second.removeAttribute("id")
        third.removeAttribute("id")
        fourth.removeAttribute("id")

        const diff1 = dd.diff(first, second)
        expect(diff1).toHaveLength(2)

        first.selected = true
        const diff2 = dd.diff(first, second)
        expect(diff2).toHaveLength(3)

        const diff3 = dd.diff(first, third)
        expect(diff3).toHaveLength(1)

        fourth.selected = true // makes selection disappear from three
        const diff4 = dd.diff(first, third)
        expect(diff4).toHaveLength(2)

        const diff5 = dd.diff(second, fourth)
        expect(diff5).toHaveLength(3)
    })

    describe("option selected sync (issue #141)", () => {
        const buildSelect = (selectedAttr, selectedProp) => {
            const select = document.createElement("select")
            ;["2019", "2023", "2025"].forEach((value, index) => {
                const option = document.createElement("option")
                option.value = value
                option.textContent = value
                if (index === selectedAttr) {
                    option.setAttribute("selected", "selected")
                }
                select.appendChild(option)
            })
            if (selectedProp !== selectedAttr) {
                select.options[selectedProp].selected = true
            }
            return select
        }

        it("syncs option.selected when applying string diffs with selected attribute changes", () => {
            const from =
                '<div><select><option value="2019" selected="selected">2019</option><option value="2023">2023</option><option value="2025">2025</option></select></div>'
            const to =
                '<div><select><option value="2019">2019</option><option value="2023">2023</option><option value="2025" selected="selected">2025</option></select></div>'
            const dd = new DiffDOM()

            const diffs = dd.diff(from, to)
            expect(diffs).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ action: "modifySelected" }),
                ]),
            )

            // A select that a user has interacted with is "dirty": changing
            // the selected attribute alone no longer updates the selection.
            const target = document.createElement("div")
            target.appendChild(buildSelect(0, 0))
            target.firstElementChild.options[1].selected = true
            expect(target.firstElementChild.value).toBe("2023")

            const select = target.firstElementChild
            dd.apply(target, diffs)
            expect(select.value).toBe("2025")
            expect(Array.from(select.options).map((o) => o.selected)).toEqual([
                false,
                false,
                true,
            ])

            dd.undo(target, diffs)
            expect(select.value).toBe("2019")
            expect(Array.from(select.options).map((o) => o.selected)).toEqual([
                true,
                false,
                false,
            ])
        })

        it("updates the visible selection when applying selected attribute changes with valueDiffing disabled", () => {
            const wrap1 = document.createElement("div")
            wrap1.appendChild(buildSelect(0, 0))
            const wrap2 = document.createElement("div")
            wrap2.appendChild(buildSelect(2, 2))
            const sel1 = wrap1.firstElementChild
            const sel2 = wrap2.firstElementChild
            // Simulate a user having toggled between two options: both become
            // dirty, so setAttribute("selected") alone no longer selects the
            // option that carries the attribute.
            sel1.options[2].selected = true
            sel1.options[1].selected = true
            expect(sel1.value).toBe("2023")

            const dd = new DiffDOM({ valueDiffing: false })
            const diffs = dd.diff(sel1, sel2)
            expect(diffs.some((d) => d.action === "modifySelected")).toBe(false)

            dd.apply(sel1, diffs)
            expect(sel1.value).toBe("2025")
            expect(sel1.isEqualNode(sel2)).toBe(true)

            dd.undo(sel1, diffs)
            expect(sel1.value).toBe("2019")
        })

        it("records boolean selected on OPTION nodes in stringToObj like nodeToObj", () => {
            const html =
                '<select><option value="a">a</option><option value="b" selected="selected">b</option></select>'

            const fromString = stringToObj(html, {
                valueDiffing: true,
                caseSensitive: false,
            })
            expect(fromString.childNodes[0].selected).toBe(false)
            expect(fromString.childNodes[1].selected).toBe(true)

            const withStringDiffingOff = stringToObj(html, {
                valueDiffing: false,
                caseSensitive: false,
            })
            expect(withStringDiffingOff.childNodes[0].selected).toBeUndefined()
            expect(withStringDiffingOff.childNodes[1].selected).toBeUndefined()
        })
    })
})
