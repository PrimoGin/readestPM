import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BookDoc } from '@/libs/document';
import type { Renderer } from '@/types/view';

// A jump to a section that isn't loaded hides the page until it renders. A
// second jump meanwhile, to a section that is loaded, makes the first give up
// before showing the page again: the second has to show it, or the reader
// stays blank until the next jump. Read Aloud following its voice across
// chapters and a turn made at the same time are two such jumps.

const makeSection = (name: string, wait?: Promise<void>) => {
  const html = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${name}</title></head>
<body>${`<p>${name} text</p>`.repeat(60)}</body></html>`;
  const src = URL.createObjectURL(new Blob([html], { type: 'application/xhtml+xml' }));
  return {
    load: async () => {
      await wait;
      return src;
    },
    unload: () => {},
    size: html.length,
  };
};

describe('paginator jump interrupted by another (browser)', () => {
  let paginator: Renderer | null = null;

  beforeAll(async () => {
    await import('foliate-js/paginator.js');
  }, 30000);

  afterEach(() => {
    paginator?.destroy();
    paginator?.remove();
    paginator = null;
  });

  it.each(['scrolled', 'paginated'])('leaves the page visible, %s', async (flow) => {
    let arrive = () => {};
    const slow = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const sections = ['a', 'b', 'c', 'd', 'e'].map((name) => makeSection(name));
    sections.push(makeSection('f', slow));
    const el = document.createElement('foliate-paginator') as Renderer;
    Object.assign(el.style, { width: '393px', height: '800px', display: 'block' });
    el.setAttribute('flow', flow);
    document.body.append(el);
    paginator = el;
    el.open({ sections } as unknown as BookDoc);
    // d stays loaded when the reader jumps to f, two sections on.
    await el.goTo({ index: 4 });
    await vi.waitFor(() => expect(el.getContents().map((c) => c.index)).toContain(4));
    const container = el.shadowRoot!.querySelector<HTMLElement>('#container')!;

    const first = el.goTo({ index: 5 });
    await vi.waitFor(() => expect(container.style.opacity).toBe('0'));
    await el.goTo({ index: 4 });
    arrive();
    await first;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(container.style.opacity).toBe('1');
  });
});
