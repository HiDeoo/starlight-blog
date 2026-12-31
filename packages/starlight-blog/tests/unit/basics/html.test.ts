import { describe, expect, test } from 'vitest'

import { transformHTMLForMetrics, transformHTMLForRSS } from '../../../src/libs/html'

describe('transformHTMLForMetrics', () => {
  test('returns non-HTML content', () => {
    const content = `This is a test content without HTML tags.

It should return the same content without any modifications.`

    const result = transformHTMLForMetrics(content)

    expect(result.content).toBe(content)
    expect(result.images).toBe(0)
  })

  test('strips HTML tags', () => {
    const content = `<p>This is a <strong>test</strong> content with <em>HTML</em> tags.</p>`

    const result = transformHTMLForMetrics(content)

    expect(result.content).toBe('This is a test content with HTML tags.')
    expect(result.images).toBe(0)
  })

  test('strips excerpt delimiters', () => {
    const content = `Test content with excerpt delimiters.

<p hidden><!-- excerpt --></p>

Content after excerpt.`

    const result = transformHTMLForMetrics(content)

    expect(result.content).toMatchInlineSnapshot(`
      "Test content with excerpt delimiters.



      Content after excerpt."
    `)
    expect(result.images).toBe(0)
  })

  test('removes code blocks', () => {
    const content = `This is a test content with a code block.

<div class="expressive-code">
Content of the code block.
</div>

And some more content after the code block.`

    const result = transformHTMLForMetrics(content)

    expect(result.content).toMatchInlineSnapshot(`
      "This is a test content with a code block.



      And some more content after the code block."
    `)
    expect(result.images).toBe(0)
  })

  test('removes code blocks with markup-like content in HTML attributes', () => {
    const content = `This is a test content with a code block.

<div class="expressive-code">
  <figure class="frame not-content">
    <pre><code>test</code></pre>
    <button title="Copy to clipboard" data-copied="Copied!" data-code="> Option<test>"></button>
  </figure>
</div>

And some more content after the code block.`

    const result = transformHTMLForMetrics(content)

    expect(result.content).toMatchInlineSnapshot(`
      "This is a test content with a code block.



      And some more content after the code block."
    `)
    expect(result.images).toBe(0)
  })

  test('counts images', () => {
    const content = `<p>This is a test content with an image.</p>

<img src="image.jpg" alt="Test Image" />

<p>And some more content after the image.</p>

And another image:

<img src="another-image.jpg" alt="Another Test Image" />`

    const result = transformHTMLForMetrics(content)

    expect(result.content).toMatchInlineSnapshot(`
      "This is a test content with an image.



      And some more content after the image.

      And another image:

      "
    `)
    expect(result.images).toBe(2)
  })
})

describe('transformHTMLForRSS', () => {
  const site = new URL('https://example.com')

  test.each([
    ['link', '<a href="/blog/">Blog</a>', '<a href="https://example.com/blog/">Blog</a>'],
    ['image', '<img src="/a.png">', '<img src="https://example.com/a.png">'],
    [
      'responsive image',
      '<img src="/a.png" srcset="/a.png 1x, /a@2x.png 2x">',
      '<img src="https://example.com/a.png" srcset="https://example.com/a.png 1x, https://example.com/a@2x.png 2x">',
    ],
    [
      'responsive image without spaces between candidates',
      '<img srcset="/a.png 1.5x,/b.png 200w,/c.png 2x">',
      '<img srcset="https://example.com/a.png 1.5x,https://example.com/b.png 200w,https://example.com/c.png 2x">',
    ],
    [
      'responsive image with a space before the candidate separator',
      '<img srcset="/a.png 100w 50h,/b.png 200w 100h ,/c.png 300w 150h">',
      '<img srcset="https://example.com/a.png 100w 50h,https://example.com/b.png 200w 100h ,https://example.com/c.png 300w 150h">',
    ],
    [
      'responsive image with a space before the candidate separator and no descriptor',
      '<img srcset="/a.png ,/b.png 2x">',
      '<img srcset="https://example.com/a.png ,https://example.com/b.png 2x">',
    ],
    [
      'picture',
      '<picture><source srcset="/a.avif"><img src="/a.png"></picture>',
      '<picture><source srcset="https://example.com/a.avif"><img src="https://example.com/a.png"></picture>',
    ],
    [
      'video',
      '<video poster="/a.png"><source src="/a.mp4"></video>',
      '<video poster="https://example.com/a.png"><source src="https://example.com/a.mp4"></video>',
    ],
  ])('transforms relative URLs to absolute URLs in a %s', (_, content, expected) => {
    expect(transformHTMLForRSS(content, site)).toBe(expected)
  })

  test.each([
    'https://cdn.example.com/w=100,/a.png 1x,https://cdn.example.com/w=200,/a.png 2x',
    '//cdn.example.com/a.png 1x, //cdn.example.com/a@2x.png 2x',
  ])('does not transform absolute URLs in `srcset="%s"`', (srcset) => {
    expect(transformHTMLForRSS(`<img srcset="${srcset}">`, site)).toBe(`<img srcset="${srcset}">`)
  })

  test('does not repeat the base of a site deployed to a subpath', () => {
    expect(transformHTMLForRSS('<a href="/docs/blog/">Blog</a>', new URL('https://example.com/docs/'))).toBe(
      '<a href="https://example.com/docs/blog/">Blog</a>',
    )
  })

  test('does not transform protocol-relative URLs', () => {
    const content = '<a href="//cdn.example.com/a.pdf">PDF</a>'

    expect(transformHTMLForRSS(content, site)).toBe(content)
  })
})
