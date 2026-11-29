/** @param {unknown} value */
export function parseEnrollmentTotals(value) {
  if (typeof value !== 'object' || value === null) return null;
  const { integrado, subsequente, total } =
    /** @type {Record<string, unknown>} */ (value);
  if (
    typeof integrado !== 'number' ||
    typeof subsequente !== 'number' ||
    typeof total !== 'number' ||
    ![integrado, subsequente, total].every(Number.isSafeInteger) ||
    integrado < 0 ||
    subsequente < 0 ||
    total < Math.max(integrado, subsequente) ||
    total > integrado + subsequente
  )
    return null;

  return { integrado, subsequente, total };
}
