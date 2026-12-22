import { describe, expect, it } from 'vitest';
import { selectAt } from '@/pm/ThemedPickers';

// The audiobook page holds a chapter-range select beside its back button and
// chapter buttons. A tap on those must not open the select's sheet.
describe('audiobook page and the themed select sheet', () => {
  const page = (wrapped: boolean) => {
    const box = document.createElement('div');
    box.innerHTML = `<button id="back">Back</button>${
      wrapped
        ? '<div><select><option>1</option></select></div>'
        : '<select><option>1</option></select>'
    }<ol><li><button id="chapter">1.</button></li></ol>`;
    document.body.replaceChildren(box);
    return box;
  };

  it('a select alone in the page box catches every tap there', () => {
    page(false);
    expect(selectAt(document.getElementById('back'), 0, 0)).not.toBeNull();
  });

  it('in a box of its own, the back button and chapters stay buttons', () => {
    page(true);
    expect(selectAt(document.getElementById('back'), 0, 0)).toBeNull();
    expect(selectAt(document.getElementById('chapter'), 0, 0)).toBeNull();
  });
});
