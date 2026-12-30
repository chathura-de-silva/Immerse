/**
 * post-info.js
 * Reads who posted a feed post, when, and its caption from Instagram's markup.
 *
 * Feed posts no longer have a <header>, and the whole feed sits in one <section>, so
 * the parts are found by document order instead of container selectors:
 *   author link + avatar + <time>  →  media  →  Like button  →  "Liked by …"
 *   →  author link  →  caption span[dir="auto"]  →  "more" toggle
 */

/**
 * @typedef {Object} PostInfo
 * @property {string} username
 * @property {string} [avatarUrl]
 * @property {string} [timeText] Instagram's short relative time, e.g. "1w".
 * @property {string} [dateTime] ISO timestamp.
 * @property {string} [dateTitle] Full date, e.g. "Dec 18, 2026".
 * @property {string} [caption] Caption as shown in the feed (may be truncated).
 */

const PROFILE_PATH = /^\/([A-Za-z0-9._]+)\/$/;
const RESERVED_PATHS = new Set(['explore', 'reels', 'reel', 'stories', 'direct', 'accounts', 'p', 'tv']);

/**
 * @param {HTMLAnchorElement} link
 * @returns {string|null} The username a profile link points to.
 */
function getProfileUsername(link) {
  const match = (link.getAttribute('href') || '').match(PROFILE_PATH);
  if (!match || RESERVED_PATHS.has(match[1].toLowerCase())) return null;
  return match[1];
}

/**
 * @param {Node} reference
 * @param {Node} node
 * @returns {boolean} Whether node comes after reference in document order.
 */
function isAfter(reference, node) {
  return !!(reference.compareDocumentPosition(node) & 4 /* Node.DOCUMENT_POSITION_FOLLOWING */);
}

/**
 * Returns the visible text of an element without its interactive children
 * (the "more" toggle) and with whitespace normalised.
 *
 * @param {HTMLElement} element
 * @returns {string}
 */
function getCaptionText(element) {
  const copy = element.cloneNode(true);
  copy.querySelectorAll('button, [role="button"]').forEach(el => el.remove());
  return (copy.textContent || '').replace(/\s+/g, ' ').trim();
}

/**
 * Finds the caption shown under the post's action bar.
 *
 * @param {HTMLElement} article
 * @param {string} username
 * @returns {string}
 */
function findCaption(article, username) {
  const likeIcon = article.querySelector('svg[aria-label="Like"], svg[aria-label="Unlike"]');
  if (!likeIcon) return '';

  // The caption row starts with a link to the author, after the action bar
  const authorLink = Array.from(article.querySelectorAll(`a[href="/${username}/"]`))
    .find(link => isAfter(likeIcon, link));
  if (!authorLink) return '';

  // Walk up to the row that also holds the caption span next to that link
  let row = authorLink.parentElement;
  for (let depth = 0; row && row !== article && depth < 6; depth++) {
    if (row.contains(likeIcon)) break;
    const caption = Array.from(row.querySelectorAll('span[dir="auto"]'))
      .find(span => isAfter(authorLink, span) && !authorLink.contains(span) && !span.closest('a'));
    if (caption) return getCaptionText(caption);
    row = row.parentElement;
  }

  return '';
}

/**
 * Extracts the details of a feed post.
 *
 * @param {HTMLElement} tile Post container.
 * @returns {PostInfo|null} Null when the tile is not a feed post or has no author.
 */
export function extractPostInfo(tile) {
  if (!tile || tile.tagName !== 'ARTICLE' || !tile.querySelectorAll) return null;

  // The first profile link of a post is its author (the first one of a collab post)
  let username = null;
  for (const link of tile.querySelectorAll('a[href]')) {
    username = getProfileUsername(link);
    if (username) break;
  }
  if (!username) return null;

  const avatars = Array.from(tile.querySelectorAll('img[alt$="profile picture"]'));
  const avatar = avatars.find(img => img.alt.startsWith(`${username}'s`)) || avatars[0];

  const time = tile.querySelector('time[datetime]');

  return {
    username,
    avatarUrl: avatar ? (avatar.currentSrc || avatar.src || undefined) : undefined,
    timeText: time ? (time.textContent || '').trim() || undefined : undefined,
    dateTime: time ? time.getAttribute('datetime') || undefined : undefined,
    dateTitle: time ? time.getAttribute('title') || undefined : undefined,
    caption: findCaption(tile, username) || undefined
  };
}
