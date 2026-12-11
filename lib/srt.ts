export type SrtEntry = {
  index: number;
  start: number;
  end: number;
  text: string;
};

export type SrtParseResult = {
  entries: SrtEntry[];
  errors: string[];
};

export type SrtValidationResult = SrtParseResult & {
  valid: boolean;
};

type RawWord = {
  text: string;
  start: number | null;
  end: number | null;
};

const punctuationOnly = /^[\p{P}\p{S}]+$/u;
const timestampPattern =
  /^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{1,3})\s+-->\s+(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{1,3})\s*$/u;

export function formatSrtTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new RangeError("SRT timestamps must be finite, non-negative numbers.");
  }

  const milliseconds = Math.round(seconds * 1000);
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const wholeSeconds = Math.floor((milliseconds % 60_000) / 1000);
  const remainder = milliseconds % 1000;

  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    `${String(wholeSeconds).padStart(2, "0")},${String(remainder).padStart(3, "0")}`,
  ].join(":");
}

function readTimestamp(
  hours: string,
  minutes: string,
  seconds: string,
  milliseconds: string,
) {
  return (
    Number(hours) * 3600 +
    Number(minutes) * 60 +
    Number(seconds) +
    Number(milliseconds.padEnd(3, "0")) / 1000
  );
}

function parseTimingLine(line: string): [number, number] | null {
  const match = timestampPattern.exec(line.trim());
  if (!match) return null;

  const start = readTimestamp(match[1], match[2], match[3], match[4]);
  const end = readTimestamp(match[5], match[6], match[7], match[8]);
  return [start, end];
}

export function parseSrtContent(content: string): SrtParseResult {
  const entries: SrtEntry[] = [];
  const errors: string[] = [];
  const blocks: string[][] = [];
  let currentBlock: string[] = [];
  const lines = content.replace(/^\uFEFF/u, "").split(/\r?\n/u);

  for (const line of lines) {
    if (line.trim() === "") {
      if (currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
    } else {
      currentBlock.push(line);
    }
  }
  if (currentBlock.length > 0) blocks.push(currentBlock);

  if (blocks.length === 0) {
    return { entries, errors: ["SRT content is empty."] };
  }

  let previousStart = -1;
  blocks.forEach((block, blockIndex) => {
    const blockNumber = blockIndex + 1;
    if (block.length < 3) {
      errors.push(`Entry ${blockNumber} must include a number, timing, and word.`);
      return;
    }

    const indexText = block[0].trim();
    const index = /^\d+$/u.test(indexText) ? Number(indexText) : Number.NaN;
    if (!Number.isInteger(index) || index < 1) {
      errors.push(`Entry ${blockNumber} has an invalid sequence number.`);
    } else if (index !== blockNumber) {
      errors.push(`Entry ${blockNumber} should be numbered ${blockNumber}.`);
    }

    const timing = parseTimingLine(block[1]);
    if (!timing) {
      errors.push(`Entry ${blockNumber} has an invalid SRT timestamp line.`);
      return;
    }

    const [start, end] = timing;
    if (end <= start) {
      errors.push(`Entry ${blockNumber} must end after it starts.`);
    }
    if (start < previousStart) {
      errors.push(`Entry ${blockNumber} starts before the previous entry.`);
    }
    previousStart = start;

    const text = block.slice(2).join(" ").trim();
    if (!text) {
      errors.push(`Entry ${blockNumber} has no caption text.`);
    } else if (text.split(/\s+/u).length !== 1) {
      errors.push(`Entry ${blockNumber} must contain exactly one word.`);
    }

    if (Number.isInteger(index) && index > 0) {
      entries.push({ index, start, end, text });
    }
  });

  return { entries, errors };
}

export function validateSrtContent(content: string): SrtValidationResult {
  const parsed = parseSrtContent(content);
  return { ...parsed, valid: parsed.errors.length === 0 };
}

function extractTextAndTimestamp(value: unknown): {
  text: string;
  timestamp: [number, number] | null;
} | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const chunk = value as Record<string, unknown>;
  if (typeof chunk.text !== "string") return null;

  if (!Array.isArray(chunk.timestamp) || chunk.timestamp.length < 2) {
    return { text: chunk.text, timestamp: null };
  }

  const [start, end] = chunk.timestamp;
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start
  ) {
    return { text: chunk.text, timestamp: null };
  }

  return { text: chunk.text, timestamp: [start, end] };
}

function isWhisperResult(
  value: unknown,
): value is { text?: unknown; chunks?: unknown } {
  return typeof value === "object" && value !== null;
}

function collectWords(result: unknown): RawWord[] {
  if (!isWhisperResult(result)) return [];

  const chunks = Array.isArray(result.chunks)
    ? result.chunks
        .map(extractTextAndTimestamp)
        .filter((chunk): chunk is NonNullable<typeof chunk> => chunk !== null)
    : [];
  const chunksWithWords = chunks.filter((chunk) =>
    chunk.text
      .trim()
      .split(/\s+/u)
      .some((token) => token && !punctuationOnly.test(token)),
  );
  const segments =
    chunksWithWords.length > 0
      ? chunks
      : typeof result.text === "string"
        ? [{ text: result.text, timestamp: null }]
        : [];
  const words: RawWord[] = [];
  let pendingPrefix = "";

  for (const segment of segments) {
    const tokens = segment.text.trim().split(/\s+/u).filter(Boolean);
    if (tokens.length === 0) continue;

    const weightedTokens: { text: string; weight: number }[] = [];
    for (const token of tokens) {
      if (punctuationOnly.test(token)) {
        if (weightedTokens.length > 0) {
          weightedTokens[weightedTokens.length - 1].text += token;
        } else if (words.length > 0) {
          words[words.length - 1].text += token;
        } else {
          pendingPrefix += token;
        }
      } else {
        weightedTokens.push({
          text: `${pendingPrefix}${token}`,
          weight: Math.max(1, token.length),
        });
        pendingPrefix = "";
      }
    }

    const span = segment.timestamp;
    const totalWeight = weightedTokens.reduce(
      (total, token) => total + token.weight,
      0,
    );
    let elapsedWeight = 0;

    for (const token of weightedTokens) {
      let start: number | null = null;
      let end: number | null = null;
      if (span && totalWeight > 0) {
        const segmentDuration = span[1] - span[0];
        start = span[0] + (elapsedWeight / totalWeight) * segmentDuration;
        elapsedWeight += token.weight;
        end = span[0] + (elapsedWeight / totalWeight) * segmentDuration;
      }
      words.push({ text: token.text, start, end });
    }
  }

  return words;
}

// Whisper's strided chunks can yield overlapping or slightly out-of-order word
// timestamps, so keep every entry after the previous one before writing SRT.
function enforceChronologicalOrder(words: RawWord[]) {
  const minimumDuration = 0.001;
  let previousEnd = 0;

  for (const word of words) {
    let start = word.start ?? 0;
    let end = word.end ?? start + 0.35;

    start = Math.max(start, previousEnd);
    if (end <= start) {
      end = start + minimumDuration;
    }
    end = Math.max(end, start + minimumDuration);

    word.start = start;
    word.end = end;
    previousEnd = end;
  }
}

function fillMissingTimestamps(words: RawWord[], audioDuration: number) {
  let index = 0;
  while (index < words.length) {
    if (words[index].start !== null && words[index].end !== null) {
      index += 1;
      continue;
    }

    const runStart = index;
    while (
      index < words.length &&
      (words[index].start === null || words[index].end === null)
    ) {
      index += 1;
    }
    const runEnd = index;
    const count = runEnd - runStart;
    const left = runStart > 0 ? words[runStart - 1].end ?? 0 : 0;
    const right =
      runEnd < words.length
        ? words[runEnd].start ?? left
        : Number.isFinite(audioDuration) && audioDuration > left
          ? audioDuration
          : left + count * 0.35;
    const endTime = right > left ? right : left + count * 0.35;
    const totalWeight = words
      .slice(runStart, runEnd)
      .reduce((total, word) => total + Math.max(1, word.text.length), 0);
    let elapsedWeight = 0;

    for (let wordIndex = runStart; wordIndex < runEnd; wordIndex += 1) {
      const word = words[wordIndex];
      const weight = Math.max(1, word.text.length);
      const start = left + (elapsedWeight / totalWeight) * (endTime - left);
      elapsedWeight += weight;
      const end = left + (elapsedWeight / totalWeight) * (endTime - left);
      word.start = start;
      word.end = end > start ? end : start + 0.001;
    }
  }
}

export function generateSrtContent(
  result: unknown,
  audioDuration: number,
): string {
  const words = collectWords(result);
  if (words.length === 0) return "";

  fillMissingTimestamps(words, audioDuration);
  enforceChronologicalOrder(words);
  return words
    .map((word, index) => {
      const startMilliseconds = Math.round((word.start ?? 0) * 1000);
      const endMilliseconds = Math.max(
        startMilliseconds + 1,
        Math.round((word.end ?? (word.start ?? 0) + 0.35) * 1000),
      );
      return `${index + 1}\n${formatSrtTimestamp(startMilliseconds / 1000)} --> ${formatSrtTimestamp(endMilliseconds / 1000)}\n${word.text}`;
    })
    .join("\n\n");
}
