// Deterministic checks complement model extraction. Similarity never overrides identity or size.
export function normalizeDigits(value) {
  return String(value || "").replace(/[०-९]/g, (c) =>
    String("०१२३४५६७८९".indexOf(c)),
  );
}
export function words(value) {
  return normalizeDigits(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‐‑–—-]/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}.]+/gu, " ")
    .trim()
    .split(/\s+/);
}
export function compact(value) {
  return words(value).join("");
}
const UNIT_GROUPS = {
  box: [
    "box",
    "boxes",
    "carton",
    "cartons",
    "case",
    "cases",
    "बॉक्स",
    "बाक्स",
    "कार्टन",
    "पेटी",
  ],
  packet: [
    "packet",
    "packets",
    "pack",
    "packs",
    "pkt",
    "pkts",
    "पैकेट",
    "पैकेट्स",
    "पैक",
  ],
  bag: ["bag", "bags", "बैग", "थैला", "थैले"],
  jar: ["jar", "jars", "जार"],
};
export function canonicalUnit(value) {
  const v = String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .trim();
  return (
    Object.entries(UNIT_GROUPS).find(([, list]) => list.includes(v))?.[0] ||
    null
  );
}
const COUNTS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  छह: 6,
  छः: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  ग्यारह: 11,
  बारह: 12,
  तेरह: 13,
  चौदह: 14,
  पंद्रह: 15,
  सोलह: 16,
  सत्रह: 17,
  अठारह: 18,
  उन्नीस: 19,
  बीस: 20,
};
const unitTerms = Object.values(UNIT_GROUPS)
  .flat()
  .sort((a, b) => b.length - a.length)
  .join("|");
const countTerms = Object.keys(COUNTS)
  .sort((a, b) => b.length - a.length)
  .join("|");
export function verifyQuantity(line) {
  if (line.quantity === null)
    return {
      verified: false,
      reason: "Requested quantity is missing.",
      observed: [],
    };
  const unit = canonicalUnit(line.unit);
  if (!unit)
    return {
      verified: false,
      reason: "Order unit is missing or unsupported.",
      observed: [],
    };
  const source = normalizeDigits(line.evidence)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\|/g, " ");
  const regex = new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}.])(-?\\d+(?:,\\d{3})*(?:\\.\\d+)?|${countTerms})\\s*(${unitTerms})(?![\\p{L}\\p{M}])`,
    "gu",
  );
  const observed = [...source.matchAll(regex)]
    .filter((m) => canonicalUnit(m[2]) === unit)
    .map((m) => ({
      quantity: COUNTS[m[1]] ?? Number(m[1].replaceAll(",", "")),
      unit,
      quote: m[0],
    }));
  const values = [...new Set(observed.map((x) => x.quantity))];
  return {
    verified: values.length === 1 && values[0] === line.quantity,
    observed,
    reason:
      values.length === 0
        ? "The requested quantity and unit are not explicit together in the source."
        : values.length > 1
          ? "The source contains conflicting quantities for this unit."
          : values[0] !== line.quantity
            ? "The extracted quantity disagrees with the source."
            : "Requested quantity and unit verified against the source.",
  };
}
export function packSizes(value) {
  const source = normalizeDigits(value).normalize("NFKC").toLowerCase();
  const regex =
    /(?<![\p{L}\p{M}\p{N}.])(\d+(?:\.\d+)?)\s*(kilograms?|kilos?|kgs?|किलो(?:ग्राम)?|grams?|gms?|gm|g|ग्राम|millilit(?:re|er)s?|ml|मिलीलीटर|lit(?:re|er)s?|l|लीटर)(?![\p{L}\p{M}\p{N}])/gu;
  return [...source.matchAll(regex)].map((m) => {
    const u = m[2],
      weight = /^(?:k|g|क|ग)/.test(u),
      multiplier = /^(?:k|क)/.test(u) || /^(?:lit|l$|ली)/.test(u) ? 1000 : 1;
    return {
      value: Number(m[1]) * multiplier,
      dimension: weight ? "mass" : "volume",
      quote: m[0],
    };
  });
}
export function caseCounts(value) {
  const s = normalizeDigits(value).toLowerCase();
  return [
    ...s.matchAll(
      /(?:box(?:es)?|cartons?|cases?|बॉक्स)\s+(?:of|में)\s*(\d+)|(\d+)\s*(?:wala|वाला)\s*(?:box|बॉक्स)/gu,
    ),
  ].map((m) => Number(m[1] || m[2]));
}
function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = old;
    }
  }
  return row[b.length];
}
export function identityMatch(value, product) {
  const tokens = words(value);
  return (product.identities || []).some((identity) => {
    const target = words(identity);
    if (target.length > tokens.length) return false;
    for (let i = 0; i <= tokens.length - target.length; i++) {
      let edits = 0;
      let valid = true;
      for (let j = 0; j < target.length; j++) {
        const a = tokens[i + j],
          b = target[j];
        if (a === b) continue;
        // One Latin spelling edit per identity is allowed; never fuzzy-match units or numbers.
        if (
          a.length >= 4 &&
          b.length >= 4 &&
          /^[a-z]+$/.test(a + b) &&
          editDistance(a, b) === 1
        )
          edits++;
        else valid = false;
      }
      if (valid && edits <= 1) return true;
    }
    return false;
  });
}
export function productEvidence(line, product) {
  const refIdentity = identityMatch(line.reference, product),
    sourceIdentity = identityMatch(line.evidence, product);
  const refPacks = packSizes(line.reference),
    sourcePacks = packSizes(line.evidence),
    cataloguePacks = packSizes(product.pack);
  const requested = sourcePacks.length ? sourcePacks : refPacks;
  const expected = cataloguePacks[0];
  const compatible = (p) =>
    p.dimension === expected.dimension &&
    Math.abs(p.value - expected.value) < 0.001;
  const conflictingSize = [...refPacks, ...sourcePacks].some(
    (p) => !compatible(p),
  );
  const counts = [
    ...caseCounts(line.reference),
    ...caseCounts(line.evidence),
    ...(canonicalUnit(line.unit) === "box"
      ? line.caseCountConstraints || []
      : []),
  ];
  const conflictingCount = counts.some(
    (n) => product.packCount === undefined || n !== product.packCount,
  );
  return {
    identity: refIdentity && sourceIdentity,
    packExplicit: sourcePacks.length > 0,
    packCompatible: !conflictingSize,
    caseCompatible: !conflictingCount,
    sourcePacks,
    referencePacks: refPacks,
  };
}

export function expandTableEvidence(line, source) {
  const rows = source
    .split(/\r?\n/)
    .filter((row) => row.trim().startsWith("|") && row.includes(line.evidence));
  if (rows.length === 1 && rows[0].trim() !== line.evidence.trim())
    return {
      ...line,
      modelEvidence: line.evidence,
      evidence: rows[0].trim(),
      evidenceExpansion: "unique source table row",
    };
  return line;
}

export function explicitCaseConstraints(value) {
  const s = normalizeDigits(value).toLowerCase();
  return [
    ...s.matchAll(
      /(?:each|every|per)\s+(?:box|carton|case)\s+(?:(?:must|should)\s+)?(?:contain|contains|have|has)\s+(\d+)\s*(?:packs?|packets?|pieces?)|(\d+)\s*(?:packs?|packets?|pieces?)\s+per\s+(?:box|carton|case)/gu,
    ),
  ].map((m) => Number(m[1] || m[2]));
}
export function scopeLineEvidence(line, catalogue) {
  // Models may quote a whole multi-item message. Do not apply another item's pack to this line.
  const parts = line.evidence
    .split(/\s+and\s+|\s+और\s+|;\s*|\r?\n/iu)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2) return line;
  const candidates = parts.filter(
    (evidence) =>
      verifyQuantity({ ...line, evidence }).verified &&
      catalogue.some((p) => {
        const e = productEvidence({ ...line, evidence }, p);
        return e.identity && e.packCompatible && e.caseCompatible;
      }),
  );
  if (candidates.length !== 1) return line;
  return {
    ...line,
    modelEvidence: line.modelEvidence || line.evidence,
    evidence: candidates[0],
    evidenceScope:
      "unique product-and-quantity clause from the exact source quote",
  };
}
