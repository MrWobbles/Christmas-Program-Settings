/**
 * Shared karaoke word-wrapping and smooth fill utilities for all Christmas programs.
 */

export function wrapKaraokeWords(containers: Iterable<Element>): HTMLSpanElement[] {
  const words: HTMLSpanElement[] = [];
  for (const el of containers) {
    const nodes = Array.from(el.childNodes);
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent) {
        const parts = node.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
          } else {
            const span = document.createElement('span');
            span.className = 'karaoke-word';
            span.textContent = part;
            frag.appendChild(span);
            words.push(span);
          }
        }
        el.replaceChild(frag, node);
      }
    }
  }
  return words;
}

export function resetKaraokeWords(words: HTMLSpanElement[]): void {
  for (const w of words) {
    w.classList.remove('is-sung', 'is-current');
    w.style.removeProperty('--fill');
  }
}

export function applyKaraokeState(
  words: HTMLSpanElement[],
  currentIdx: number,
  fillPct = 100
): void {
  words.forEach((w, i) => {
    w.classList.remove('is-sung', 'is-current');
    if (i < currentIdx) {
      w.classList.add('is-sung');
      w.style.removeProperty('--fill');
    } else if (i === currentIdx) {
      w.classList.add('is-current');
      w.style.setProperty('--fill', `${fillPct}%`);
    } else {
      w.style.removeProperty('--fill');
    }
  });
}

export function updateKaraokeWords(
  words: HTMLSpanElement[],
  currentTime: number,
  start: number,
  end: number,
  isPlaying: boolean
): void {
  if (!words.length) return;

  if (!Number.isFinite(start) || currentTime < start) {
    resetKaraokeWords(words);
    return;
  }

  const duration = Math.max(0.5, end - start);
  const progress = Math.max(0, Math.min(0.9999, (currentTime - start) / duration));
  const exactPos = progress * words.length;
  const currentIdx = Math.floor(exactPos);
  const fillPct = Math.round((exactPos - currentIdx) * 100);

  applyKaraokeState(words, currentIdx, fillPct);
}

export function updateKaraokeWordsAtWordStarts(
  words: HTMLSpanElement[],
  currentTime: number,
  wordStarts: number[],
  fallbackEnd: number,
  isPlaying: boolean
): void {
  if (!words.length || !wordStarts.length) return;

  let currentIdx = -1;
  for (let i = 0; i < Math.min(words.length, wordStarts.length); i++) {
    if (Number.isFinite(wordStarts[i]) && currentTime >= wordStarts[i]) {
      currentIdx = i;
    }
  }

  if (currentIdx === -1) {
    resetKaraokeWords(words);
    return;
  }

  const wStart = wordStarts[currentIdx];
  const nextWordStart = wordStarts[currentIdx + 1];
  const wEnd = Number.isFinite(nextWordStart) && nextWordStart > wStart ? nextWordStart : fallbackEnd;
  const duration = Math.max(0.08, wEnd - wStart);
  const fillPct = Math.max(0, Math.min(100, Math.round(((currentTime - wStart) / duration) * 100)));

  applyKaraokeState(words, currentIdx, fillPct);
}
