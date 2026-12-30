/**
 * post-info.js
 * Auto-hiding strip in the viewer showing who posted the current feed post, when,
 * and its caption.
 */

import { createElement } from '../../utils/dom-helpers.js';

const INSTAGRAM_ORIGIN = 'https://www.instagram.com';

/**
 * Builds the post info strip (hidden until a post with details is shown).
 *
 * @returns {{root: HTMLElement, avatarLink: HTMLAnchorElement, avatar: HTMLImageElement,
 *   author: HTMLAnchorElement, time: HTMLElement, caption: HTMLElement}}
 */
export function createPostInfoDom() {
  const linkAttributes = { target: '_blank', rel: 'noopener noreferrer' };

  const avatar = createElement('img', {
    className: 'immerse-post-info-avatar',
    attributes: { alt: '', draggable: 'false' }
  });
  const avatarLink = createElement('a', {
    className: 'immerse-post-info-avatar-link',
    attributes: { ...linkAttributes, tabindex: '-1', 'aria-hidden': 'true' },
    children: [avatar]
  });
  // Never show a broken image (e.g. an expired CDN signature)
  avatar.addEventListener('error', () => { avatarLink.style.display = 'none'; });

  const author = createElement('a', { className: 'immerse-post-info-author', attributes: linkAttributes });
  const time = createElement('time', { className: 'immerse-post-info-time' });
  const meta = createElement('div', { className: 'immerse-post-info-meta', children: [author, time] });
  const caption = createElement('p', { className: 'immerse-post-info-caption' });
  const body = createElement('div', { className: 'immerse-post-info-body', children: [meta, caption] });

  const root = createElement('div', {
    className: 'immerse-post-info',
    style: { display: 'none' },
    children: [avatarLink, body]
  });

  return { root, avatarLink, avatar, author, time, caption };
}

/**
 * Renders post details into the strip, or hides it when there is nothing to show.
 * All values are written as text/attributes, never as HTML.
 *
 * @param {ReturnType<typeof createPostInfoDom>} els
 * @param {import('../../utils/post-info.js').PostInfo|null} info
 * @param {boolean} enabled
 */
export function renderPostInfo(els, info, enabled) {
  if (!els) return;
  if (!enabled || !info || !info.username) {
    els.root.style.display = 'none';
    return;
  }

  const profileUrl = `${INSTAGRAM_ORIGIN}/${encodeURIComponent(info.username)}/`;

  els.author.textContent = info.username;
  els.author.href = profileUrl;
  els.author.title = `Open ${info.username}'s profile`;
  els.avatarLink.href = profileUrl;

  if (info.avatarUrl) {
    els.avatar.src = info.avatarUrl;
    els.avatarLink.style.display = '';
  } else {
    els.avatar.removeAttribute('src');
    els.avatarLink.style.display = 'none';
  }

  els.time.textContent = info.timeText || '';
  els.time.style.display = info.timeText ? '' : 'none';
  if (info.dateTime) {
    els.time.setAttribute('datetime', info.dateTime);
  } else {
    els.time.removeAttribute('datetime');
  }
  els.time.title = info.dateTitle || '';

  els.caption.textContent = info.caption || '';
  els.caption.style.display = info.caption ? '' : 'none';

  els.root.style.display = 'flex';
}
