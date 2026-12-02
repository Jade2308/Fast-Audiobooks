export function getCleanName(name: string): string {
  return name.replace(/\.(m4a|mp3|m4b|aac|ogg)$/i, '');
}

export function getEpisodeTag(name: string): string | null {
  const match = name.match(/(?:Tập|Chương|Part|Phần|Ep|Chap)\s*\d+(?:\s*[/\\-]\s*\d+)?/i);
  return match ? match[0] : null;
}

/**
 * Tên chương rút gọn tương đồng 100% Chapter.kt trên Android.
 */
export function getShortTitle(rawFileName: string, bookTitle: string = ''): string {
  const clean = getCleanName(rawFileName).trim();

  if (bookTitle.trim()) {
    const trimmedBook = bookTitle.trim().toLowerCase();
    if (clean.toLowerCase().startsWith(trimmedBook)) {
      const remainder = clean.substring(trimmedBook.length).trim();
      const stripped = remainder.replace(/^[\s\-–—:_|.]+/, '').trim();
      if (stripped.length > 0) {
        return stripped;
      }
    }
  }

  const separators = [' – ', ' - ', ' — ', ' : ', ' | ', '_'];
  for (const sep of separators) {
    if (clean.includes(sep)) {
      const parts = clean.split(sep);
      const epRegex = /^(?:Tập|Chương|Part|Phần|Ep|Chap)\s*\d+/i;
      for (let i = 1; i < parts.length; i++) {
        const candidate = parts.slice(i).join(sep).trim();
        if (epRegex.test(candidate)) {
          return candidate;
        }
      }
    }
  }

  const epMatch = clean.match(/(?:Tập|Chương|Part|Phần|Ep|Chap)\s*\d+.*/i);
  if (epMatch) {
    return epMatch[0].trim();
  }

  if (/^\d+$/.test(clean)) {
    const num = parseInt(clean, 10);
    return `Tập ${Number.isNaN(num) ? clean : num}`;
  }

  return getEpisodeTag(clean) || clean;
}

/**
 * Natural Sort Order: Tập 1 -> Tập 2 -> ... -> Tập 10
 */
export function naturalCompare(s1: string, s2: string): number {
  const regex = /(\d+)|(\D+)/g;
  const tokens1 = s1.match(regex) || [];
  const tokens2 = s2.match(regex) || [];

  const minLen = Math.min(tokens1.length, tokens2.length);
  for (let i = 0; i < minLen; i++) {
    const t1 = tokens1[i];
    const t2 = tokens2[i];

    const isNum1 = /^\d+$/.test(t1);
    const isNum2 = /^\d+$/.test(t2);

    if (isNum1 && isNum2) {
      const n1 = BigInt(t1);
      const n2 = BigInt(t2);
      if (n1 < n2) return -1;
      if (n1 > n2) return 1;
    } else {
      const cmp = t1.localeCompare(t2, undefined, { sensitivity: 'accent' });
      if (cmp !== 0) return cmp;
    }
  }

  return tokens1.length - tokens2.length;
}
