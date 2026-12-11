// Reported version context can guide retrieval without verifying installed software.
const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const historicalCue = /\b(?:years? ago|months? ago|previously|formerly|at that time|back then|used to|prior to|old version|before upgrading)\b/i;
const currentCue = /\b(?:i(?:'m| am) testing|currently|now (?:using|testing|running)|this device|current version|installed version|we (?:are|use|have) (?:using|testing|running))\b/i;
const upgradeCue = /\b(?:(?:am|are|is|i['’]m|we['’]re|they['’]re|he['’]s|she['’]s)\s+(?:(?:now|just|currently)\s+)?(?:moving|migrating|upgrading|switching)|(?:plans? to|will)\s+(?:move|migrate|upgrade|switch))\s+to\s+/;
const productAliases = {
  'enterprise home screen': '(?:enterprise\\s+home\\s+screen|ehs)',
  'enterprise browser': '(?:enterprise\\s+browser|eb)',
};

export function interpretReportedVersions(author) {
  const mentions = author.versionMentions || [];
  const authorLines = String(author.authorQuestion || '').split(/\n+|(?<=[.!?])\s+/);
  const lines = [String(author.title || ''), ...authorLines];
  const rows = mentions.map(mention => {
    const productPattern = productAliases[mention.product] ?? escapeRegex(mention.product).replace(/\s+/g, '\\s+');
    const versionPattern = escapeRegex(mention.version);
    const versionMention = new RegExp(`\\b${productPattern}\\s*[:_-]?\\s*(?:v(?:ersion)?\\s*)?${versionPattern}(?!\\.\\d|\\d)`, 'i');
    const upgradeMention = new RegExp(upgradeCue.source + versionMention.source, 'i');
    // Match an upgrade verb directly to this version in the original author body.
    const upgradeContexts = authorLines.filter(line => upgradeMention.test(line));
    const artifactMention = new RegExp(`${versionMention.source}(?:\\.jar|@jar|\\.aar|@aar)\\b`, 'gi');
    const artifactContexts = mention.product.startsWith('emdk')
      ? authorLines.filter(line => line.search(artifactMention) >= 0)
      : [];
    const otherContexts = lines.filter(line => !upgradeContexts.includes(line) &&
      versionMention.test(artifactContexts.includes(line) ? line.replace(artifactMention, '') : line));
    const hasPast = otherContexts.some(line => historicalCue.test(line));
    const hasCurrent = otherContexts.some(line => currentCue.test(line));
    let role = 'UNRESOLVED_MENTION';
    if (upgradeContexts.length) {
      role = hasCurrent || hasPast ? 'CONFLICTING_UPGRADE_MENTION' : 'UPGRADE_TARGET_REPORTED';
    } else if (hasCurrent !== hasPast) {
      role = hasCurrent ? 'CURRENT_REPORTED' : 'HISTORICAL_REPORTED';
    } else if (artifactContexts.length && !hasCurrent) {
      role = 'ARTIFACT_VERSION_REPORTED';
    }
    const relevantContexts = otherContexts.filter(line => historicalCue.test(line) || currentCue.test(line));
    return { ...mention, role, contexts: [...upgradeContexts, ...artifactContexts, ...relevantContexts].map(line => line.slice(0, 500)) };
  });
  if (rows.length === 1 && ['CURRENT_REPORTED', 'UNRESOLVED_MENTION'].includes(rows[0].role)) {
    return { state: 'SINGLE_REPORTED_VERSION', current: mentions[0], historical: [], upgradeTargets: [], artifactVersions: [], unresolved: [], approved: false };
  }

  const active = rows.filter(row => row.role === 'CURRENT_REPORTED');
  const historical = rows.filter(row => row.role === 'HISTORICAL_REPORTED');
  const upgradeTargets = rows.filter(row => row.role === 'UPGRADE_TARGET_REPORTED');
  const artifactVersions = rows.filter(row => row.role === 'ARTIFACT_VERSION_REPORTED');
  const unresolved = rows.filter(row => ['UNRESOLVED_MENTION', 'CONFLICTING_UPGRADE_MENTION'].includes(row.role));
  const canRoute = active.length === 1 && !unresolved.length;
  let state = 'CLARIFY_VERSION_TIMELINE';
  if (canRoute) {
    if (upgradeTargets.length) state = 'EXPLICIT_CURRENT_AND_UPGRADE_TARGET_REPORTED_VERSIONS';
    else if (artifactVersions.length) state = 'EXPLICIT_CURRENT_AND_BUILD_ARTIFACT_REPORTED_VERSIONS';
    else state = 'EXPLICIT_CURRENT_AND_HISTORICAL_REPORTED_VERSIONS';
  }
  return {
    state,
    current: canRoute ? { product: active[0].product, version: active[0].version } : null,
    historical,
    upgradeTargets,
    artifactVersions,
    unresolved,
    rows,
    approved: false,
  };
}

export function versionRoutingGap(timeline) {
  if (timeline.current) return null;
  const { upgradeTargets, artifactVersions, historical } = timeline;
  const versions = entries => entries.map(({ product, version }) => ({ product, version }));
  if (upgradeTargets.length) return { reason: 'UPGRADE_TARGET_REPORTED_CURRENT_UNKNOWN', upgradeTargets: versions(upgradeTargets) };
  if (artifactVersions.length) return { reason: 'BUILD_ARTIFACT_REPORTED_CURRENT_UNKNOWN', artifactVersions: versions(artifactVersions) };
  if (historical.length && !timeline.unresolved.length) return { reason: 'HISTORICAL_VERSION_REPORTED_CURRENT_UNKNOWN', historical: versions(historical) };
  return null;
}
