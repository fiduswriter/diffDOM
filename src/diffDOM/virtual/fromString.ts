import { DiffDOMOptionsPartial, nodeType } from "../types"

// from html-parse-stringify (MIT)

const whitespaceRE = /\s/
const tagNameStartRE = /[a-zA-Z:_]/

function unescape(string: string) {
    return string
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
}

// create optimized lookup object for
// void elements as listed here:
// https://www.w3.org/html/wg/drafts/html/master/syntax.html#void-elements
const lookup = {
    area: true,
    base: true,
    br: true,
    col: true,
    embed: true,
    hr: true,
    img: true,
    input: true,
    keygen: true,
    link: true,
    menuItem: true,
    meta: true,
    param: true,
    source: true,
    track: true,
    wbr: true,
}

const parseTag = (tag: string, caseSensitive: boolean) => {
    const res = {
        nodeName: "",
        attributes: {},
    }
    let voidElement = false
    const type = "tag"
    let attrStart = 0

    const tagMatch = tag.match(/<\/?([^\s]+?)[/\s>]/)
    if (tagMatch) {
        res.nodeName =
            caseSensitive || tagMatch[1] === "svg"
                ? tagMatch[1]
                : tagMatch[1].toUpperCase()
        if (lookup[tagMatch[1]] || tag.charAt(tag.length - 2) === "/") {
            voidElement = true
        }

        // handle comment tag
        if (res.nodeName.startsWith("!--")) {
            const endIndex = tag.indexOf("-->")
            return {
                type: "comment",
                node: {
                    nodeName: "#comment",
                    data: endIndex !== -1 ? tag.slice(4, endIndex) : "",
                },
                voidElement,
            }
        }
        attrStart = (tagMatch.index || 0) + tagMatch[0].length - 1
    }

    // Parse attributes with a single forward pass so long runs of spaces,
    // quotes, or "=" characters cannot trigger regex backtracking.
    let i = attrStart
    const tagLength = tag.length
    while (i < tagLength) {
        const char = tag[i]
        if (whitespaceRE.test(char) || char === "/" || char === ">") {
            i++
        } else {
            const nameStart = i
            while (
                i < tagLength &&
                !whitespaceRE.test(tag[i]) &&
                tag[i] !== "=" &&
                tag[i] !== "/" &&
                tag[i] !== ">" &&
                tag[i] !== "<" &&
                tag[i] !== '"' &&
                tag[i] !== "'"
            ) {
                i++
            }
            if (i === nameStart) {
                if (char === '"' || char === "'") {
                    const closeIndex = tag.indexOf(char, i + 1)
                    i = closeIndex === -1 ? tagLength : closeIndex + 1
                } else {
                    i++
                }
            } else {
                const name = tag.slice(nameStart, i)
                while (i < tagLength && whitespaceRE.test(tag[i])) {
                    i++
                }
                if (tag[i] !== "=") {
                    res.attributes[name] = ""
                } else {
                    i++
                    while (i < tagLength && whitespaceRE.test(tag[i])) {
                        i++
                    }
                    const quote = tag[i]
                    if (quote === '"' || quote === "'") {
                        const closeIndex = tag.indexOf(quote, i + 1)
                        if (closeIndex === -1) {
                            break
                        }
                        res.attributes[name] = tag.slice(i + 1, closeIndex)
                        i = closeIndex + 1
                    } else {
                        const valueStart = i
                        while (i < tagLength) {
                            const valueChar = tag[i]
                            if (
                                whitespaceRE.test(valueChar) ||
                                valueChar === ">" ||
                                (valueChar === "/" && tag[i + 1] === ">")
                            ) {
                                break
                            }
                            i++
                        }
                        res.attributes[name] = tag.slice(valueStart, i)
                    }
                }
            }
        }
    }

    return {
        type,
        node: res,
        voidElement,
    }
}

export const stringToObj = (
    html: string,
    options: DiffDOMOptionsPartial = {
        valueDiffing: true,
        caseSensitive: false,
    },
) => {
    const result: nodeType[] = []
    let current: { type: string; node: nodeType; voidElement: boolean }
    let level = -1
    const arr: { type: string; node: nodeType; voidElement: boolean }[] = []
    let inComponent = false,
        insideSvg = false

    // handle text at top level
    if (html.indexOf("<") !== 0) {
        const end = html.indexOf("<")
        result.push({
            nodeName: "#text",
            data: end === -1 ? html : html.substring(0, end),
        })
    }

    const handleTag = (tag: string, index: number) => {
        if (inComponent) {
            if (tag !== `</${current.node.nodeName}>`) {
                return
            } else {
                inComponent = false
            }
        }
        const isOpen = tag.charAt(1) !== "/"
        const isComment = tag.startsWith("<!--")
        const start = index + tag.length
        const nextChar = html.charAt(start)

        if (isComment) {
            const comment = parseTag(tag, options.caseSensitive).node

            // if we're at root, push new base node
            if (level < 0) {
                result.push(comment)
                return
            }
            const parent = arr[level]
            if (parent && comment.nodeName) {
                if (!parent.node.childNodes) {
                    parent.node.childNodes = []
                }
                parent.node.childNodes.push(comment)
            }
            return
        }

        if (isOpen) {
            current = parseTag(tag, options.caseSensitive || insideSvg)
            if (current.node.nodeName === "svg") {
                insideSvg = true
            }
            if (options.valueDiffing && current.node.nodeName === "OPTION") {
                current.node.selected = Boolean(
                    current.node.attributes &&
                        Object.prototype.hasOwnProperty.call(
                            current.node.attributes,
                            "selected",
                        ),
                )
            }
            level++
            if (
                !current.voidElement &&
                !inComponent &&
                nextChar &&
                nextChar !== "<"
            ) {
                if (!current.node.childNodes) {
                    current.node.childNodes = []
                }
                const data = unescape(
                    html.slice(start, html.indexOf("<", start)),
                )
                current.node.childNodes.push({
                    nodeName: "#text",
                    data,
                })
                if (
                    options.valueDiffing &&
                    current.node.nodeName === "TEXTAREA"
                ) {
                    current.node.value = data
                }
            }
            // if we're at root, push new base node
            if (level === 0 && current.node.nodeName) {
                result.push(current.node)
            }

            const parent = arr[level - 1]
            if (parent && current.node.nodeName) {
                if (!parent.node.childNodes) {
                    parent.node.childNodes = []
                }
                parent.node.childNodes.push(current.node)
            }
            arr[level] = current
        }
        if (!isOpen || current.voidElement) {
            if (
                level > -1 &&
                (current.voidElement ||
                    (options.caseSensitive &&
                        current.node.nodeName === tag.slice(2, -1)) ||
                    (!options.caseSensitive &&
                        current.node.nodeName.toUpperCase() ===
                            tag.slice(2, -1).toUpperCase()))
            ) {
                level--
                // move current up a level to match the end tag
                if (level > -1) {
                    if (current.node.nodeName === "svg") {
                        insideSvg = false
                    }
                    current = arr[level]
                }
            }
            if (!inComponent && nextChar !== "<" && nextChar) {
                // trailing text node
                // if we're at the root, push a base text node. otherwise add as
                // a child to the current node.
                const childNodes =
                    level === -1 ? result : arr[level].node.childNodes || []

                // calculate correct end of the data slice in case there's
                // no tag after the text node.
                const end = html.indexOf("<", start)
                const data = unescape(
                    html.slice(start, end === -1 ? undefined : end),
                )
                childNodes.push({
                    nodeName: "#text",
                    data,
                })
            }
        }
    }

    // Scan tags and comments from left to right without a backtracking regex.
    // Each character is consumed at most once across prefix checks, quoted
    // strings, and tag bodies, keeping parsing linear even for malformed HTML.
    const length = html.length
    let pos = 0
    while (pos < length) {
        const index = html.indexOf("<", pos)
        if (index === -1) {
            break
        }
        if (html.startsWith("<!--", index)) {
            const commentEnd = html.indexOf("-->", index + 4)
            if (commentEnd === -1) {
                break
            }
            const tagEnd = commentEnd + 3
            handleTag(html.slice(index, tagEnd), index)
            pos = tagEnd
        } else {
            let nameIndex = index + 1
            while (nameIndex < length && whitespaceRE.test(html[nameIndex])) {
                nameIndex++
            }
            while (nameIndex < length && html[nameIndex] === "/") {
                nameIndex++
            }
            if (nameIndex >= length || !tagNameStartRE.test(html[nameIndex])) {
                // Only whitespace and slashes were skipped, so no "<" lies
                // between index and nameIndex.
                pos = nameIndex
            } else {
                let tagEnd = -1
                let quote = ""
                for (let i = nameIndex; i < length; i++) {
                    const char = html[i]
                    if (quote) {
                        if (char === quote) {
                            quote = ""
                        }
                    } else if (char === '"' || char === "'") {
                        quote = char
                    } else if (char === ">") {
                        tagEnd = i + 1
                        break
                    }
                }
                if (tagEnd === -1) {
                    break
                }
                handleTag(html.slice(index, tagEnd), index)
                pos = tagEnd
            }
        }
    }
    return result[0]
}
