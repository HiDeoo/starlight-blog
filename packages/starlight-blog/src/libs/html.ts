import type { Comment, Element, Node as HastNode, Root } from 'hast'
import { fromHtml } from 'hast-util-from-html'
import { toHtml } from 'hast-util-to-html'
import { toString } from 'hast-util-to-string'
import { is } from 'unist-util-is'
import { remove } from 'unist-util-remove'

// Matches leading `/` of a path but not a protocol-relative URL, e.g. `//example.com/a.png`.
const pathLeadingSlashRegex = /^\/(?!\/)/

// Matches leading `/` of each path in a `srcset` attribute, which is either:
// - At the start of the attribute, e.g. `/a.png 1x`
// - After a comma and whitespace, e.g. `/a.png 1x, /b.png 2x`
// - After whitespace, an optional descriptor, and a comma, e.g. `/a.png 1x,/b.png 2x` or `/a.png ,/b.png 2x`
const srcSetPathLeadingSlashRegex = /(?<=^\s*|,\s+|\s(?:[\d.]+[whx]\s*)?,)\/(?!\/)/g

export function transformHTMLForRSS(html: string, baseURL: URL) {
  const ast = fromHtml(html)

  remove(ast, (node) => {
    // Transform relative paths to absolute URLs.
    if (isElementNode(node)) {
      for (const attribute of ['href', 'poster', 'src'] as const) {
        if (isStringAttribute(node, attribute)) {
          node.properties[attribute] = node.properties[attribute].replace(
            pathLeadingSlashRegex,
            () => `${baseURL.origin}/`,
          )
        }
      }

      if (isStringAttribute(node, 'srcSet')) {
        node.properties['srcSet'] = node.properties['srcSet'].replaceAll(
          srcSetPathLeadingSlashRegex,
          () => `${baseURL.origin}/`,
        )
      }
    }

    // Removals based on class names and attributes should be done before cleaning up some attributes.
    if (
      // Remove screen reader only accessibility text.
      hasCssClass(node, 'sr-only') ||
      // Remove aside icons.
      hasCssClass(node, 'starlight-aside__icon') ||
      // Remove Starlight section anchor links.
      hasCssClass(node, 'sl-anchor-link') ||
      // Remove Expressive Code line numbers.
      hasCssClass(node, 'ln')
    ) {
      return true
    }

    // Remove irrelevant attributes.
    removeAttribute(node, 'style')
    removeAttribute(node, 'className')
    removeAttribute(node, 'dataAstroSourceFile')
    removeAttribute(node, 'dataAstroSourceLoc')
    removeAttribute(node, 'dataLanguage')

    return (
      // Remove excerpt delimiters.
      isExcerpt(node) ||
      // Remove link, script, and style elements.
      isElement(node, 'link') ||
      isElement(node, 'script') ||
      isElement(node, 'style') ||
      // Remove Expressive Code copy button.
      hasAttribute(node, 'dataCode') ||
      // Remove live regions.
      hasAttribute(node, 'ariaLive')
    )
  })

  return toHtml(getBodyChildren(ast))
}

export function transformHTMLForMetrics(html: string) {
  let images = 0

  const ast = fromHtml(html)

  remove(ast, (node) => {
    // Count images.
    if (isElementNode(node) && node.tagName === 'img') images++

    return (
      // Remove screen reader only accessibility text.
      hasCssClass(node, 'sr-only') ||
      // Remove code blocks.
      hasCssClass(node, 'expressive-code')
    )
  })

  return { content: toString(ast), images }
}

function getBodyChildren(ast: Root) {
  const html = ast.children[0]
  if (!html || !isElement(html, 'html')) return ast

  const body = html.children.find((child) => isElement(child, 'body'))

  return body?.children ?? ast
}

function isElementNode(node: HastNode): node is Element {
  return is(node, { type: 'element' })
}

function isCommentNode(node: HastNode | undefined): node is Comment {
  return is(node, { type: 'comment' })
}

function isElement(node: HastNode, tagName: string): node is Element {
  return isElementNode(node) && node.tagName === tagName
}

function isStringAttribute<T extends string>(
  node: Element,
  attribute: T,
): node is Element & { properties: Record<T, string> } {
  return typeof node.properties[attribute] === 'string'
}

function hasCssClass(node: HastNode, className: string): boolean {
  return (
    isElementNode(node) &&
    Array.isArray(node.properties['className']) &&
    node.properties['className'].includes(className)
  )
}

function hasAttribute(node: HastNode, attribute: string): boolean {
  return isElementNode(node) && Object.hasOwn(node.properties, attribute)
}

function removeAttribute(node: HastNode, attribute: string) {
  if (isElementNode(node) && Object.hasOwn(node.properties, attribute)) node.properties[attribute] = undefined
}

function isExcerpt(node: HastNode): boolean {
  return (
    isElement(node, 'p') &&
    node.children.length === 1 &&
    isCommentNode(node.children[0]) &&
    node.children[0].value.trim() === 'excerpt'
  )
}
