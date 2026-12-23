import { elementNodeType } from "./types"

export class Diff {
    constructor(options = {}) {
        Object.entries(options).forEach(([key, value]) => (this[key] = value))
    }

    toString() {
        return JSON.stringify(this)
    }

    setValue(
        aKey: string | number,
        aValue:
            | string
            | number
            | boolean
            | number[]
            | { [key: string]: string | { [key: string]: string } }
            | elementNodeType,
    ) {
        this[aKey] = aValue
        return this
    }
}

const htmlNamespace = "http://www.w3.org/1999/xhtml"

const htmlTagNames: { [key: string]: string } = {
    HTMLTextAreaElement: "textarea",
    HTMLInputElement: "input",
    HTMLButtonElement: "button",
    HTMLDataElement: "data",
    HTMLLIElement: "li",
    HTMLMeterElement: "meter",
    HTMLOptionElement: "option",
    HTMLProgressElement: "progress",
    HTMLParamElement: "param",
}

const checkDomNodeType = (element, elementTypeName: string) => {
    switch (elementTypeName) {
        case "Element":
            return element.nodeType === 1
        case "Text":
            return element.nodeType === 3
        case "Comment":
            return element.nodeType === 8
        case "HTMLElement":
            return (
                element.nodeType === 1 && element.namespaceURI === htmlNamespace
            )
        default: {
            const tagName = htmlTagNames[elementTypeName]
            if (tagName) {
                const localName = (
                    element.localName ||
                    element.nodeName ||
                    ""
                ).toLowerCase()
                return (
                    element.nodeType === 1 &&
                    element.namespaceURI === htmlNamespace &&
                    localName === tagName
                )
            }
            return (
                typeof element?.ownerDocument?.defaultView?.[
                    elementTypeName
                ] === "function" &&
                element instanceof
                    element.ownerDocument.defaultView[elementTypeName]
            )
        }
    }
}

/**
 * Checks if an element is of a certain type using nodeType/namespace/tag checks
 * for DOM nodes (which work across realms and for documents without defaultView)
 * or property checks for virtual DOM objects.
 *
 * @param element The element to check
 * @param elementTypeNames The element type names to check against
 * @param simplifiedCheck If true, allows property-based checks on virtual DOM objects
 * @returns boolean indicating if the element matches any of the specified types
 */
export function checkElementType(
    element,
    simplifiedCheck = false,
    ...elementTypeNames: string[]
) {
    if (typeof element !== "object" || element === null) {
        return false
    }

    if (typeof element.nodeType === "number") {
        return elementTypeNames.some((elementTypeName) =>
            checkDomNodeType(element, elementTypeName),
        )
    }

    if (simplifiedCheck) {
        return elementTypeNames.some((elementTypeName) => {
            if (elementTypeName === "Element") {
                return (
                    (typeof element.nodeName === "string" &&
                        element.nodeName !== "#text" &&
                        element.nodeName !== "#comment") ||
                    (element.tagName && typeof element.tagName === "string") ||
                    (element.setAttribute &&
                        typeof element.setAttribute === "function")
                )
            }
            if (elementTypeName === "Text") {
                return element.nodeName === "#text"
            }
            if (elementTypeName === "Comment") {
                return element.nodeName === "#comment"
            }
            if (
                elementTypeName.startsWith("HTML") &&
                elementTypeName.endsWith("Element")
            ) {
                const tagName = elementTypeName.slice(4, -7).toLowerCase()
                return (
                    (element.nodeName &&
                        element.nodeName.toLowerCase() === tagName) ||
                    (element.tagName &&
                        element.tagName.toLowerCase() === tagName)
                )
            }
            return false
        })
    }

    return false
}
