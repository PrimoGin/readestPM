import { describe, expect, it } from 'vitest';
import { selectAt } from '@/pm/ThemedPickers';

// The audiobook page holds a chapter-range select beside its back button and
// chapter buttons. A tap on those must not open the select's sheet.
describe('audiobook page and the themed select sheet', () => {
  const page = (wrapped: boolean) => {
    const box = document.createElement('div');
    box.innerHTML = `<button id="back"><svg id="arrow"></svg>Back</button>${
      wrapped
        ? '<div><select><option>1</option></select></div>'
        : '<select><option>1</option></select>'
    }<ol><li><button id="chapter">1.</button></li></ol>`;
    document.body.replaceChildren(box);
    return box;
  };

  it.each([true, false])('the back button and chapters stay buttons (own box: %s)', (own) => {
    page(own);
    for (const id of ['back', 'arrow', 'chapter']) {
      expect(selectAt(document.getElementById(id), 0, 0)).toBeNull();
    }
  });
});
