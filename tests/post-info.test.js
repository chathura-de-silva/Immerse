import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPostInfo } from '../src/utils/post-info.js';
import { h } from './helpers/mini-dom.js';

const AVATAR = 'https://scontent.cdninstagram.com/v/t51.82787-19/avatar_n.jpg?stp=dst-jpg_s150x150';

/**
 * Mirrors the feed post markup Instagram serves (December 2026): no <header>, the
 * author row on top, then media, the action bar, "Liked by …" and the caption row.
 */
function feedPost({ authors = ['jane.doe'], captionNodes = null, leadingLinks = [] } = {}) {
  const [author] = authors;
  return h('article', {},
    h('div', {},
      ...leadingLinks.map(href => h('a', { href }, 'link')),
      h('a', { href: `/${author}/` }, h('img', { alt: `${author}'s profile picture`, src: AVATAR })),
      h('span', { dir: 'auto' }, ...authors.flatMap((name, i) => [i ? ' and ' : '', h('a', { href: `/${name}/` }, name)])),
      h('span', {}, '•'),
      h('a', { href: '/p/ABC123/' }, h('time', { datetime: '2026-12-16T15:00:04.000Z', title: 'Dec 16, 2026' }, '1w')),
      h('a', { href: '/explore/locations/1/patagonia/' }, 'Patagonia')
    ),
    h('div', {}, h('img', { alt: 'Photo by Jane', src: 'https://scontent.cdninstagram.com/post.jpg' })),
    h('section', {}, h('div', { role: 'button' }, h('svg', { 'aria-label': 'Like' }))),
    h('div', {}, h('span', { dir: 'auto' }, 'Liked by ', h('a', { href: '/friend/' }, 'friend'), ' and others')),
    captionNodes && h('div', {},
      h('a', { href: `/${author}/` }, h('span', { dir: 'auto' }, author)),
      h('span', { dir: 'auto' }, ...captionNodes)
    )
  );
}

test('extractPostInfo reads author, avatar, time and caption of a feed post', () => {
  const post = feedPost({
    captionNodes: [
      'Silhouettes of ', h('a', { href: '/explore/tags/patagonia/' }, '#patagonia'), '...  ',
      h('span', { role: 'button' }, 'more')
    ]
  });

  assert.deepEqual(extractPostInfo(post), {
    username: 'jane.doe',
    avatarUrl: AVATAR,
    timeText: '1w',
    dateTime: '2026-12-16T15:00:04.000Z',
    dateTitle: 'Dec 16, 2026',
    caption: 'Silhouettes of #patagonia...'
  });
});

test('extractPostInfo uses the first collaborator of a collab post', () => {
  const info = extractPostInfo(feedPost({ authors: ['nhm_wpy', 'shanegrossphoto'], captionNodes: ['Merry Christmas'] }));
  assert.equal(info.username, 'nhm_wpy');
  assert.equal(info.caption, 'Merry Christmas');
});

test('extractPostInfo skips links to Instagram sections when finding the author', () => {
  const info = extractPostInfo(feedPost({ leadingLinks: ['/explore/', '/reels/'] }));
  assert.equal(info.username, 'jane.doe');
});

test('extractPostInfo leaves the caption empty when a post has none', () => {
  const info = extractPostInfo(feedPost());
  assert.equal(info.username, 'jane.doe');
  assert.equal(info.caption, undefined);
});

test('extractPostInfo ignores anything that is not a feed post', () => {
  const gridTile = h('a', { href: '/jane.doe/p/ABC123/' }, h('img', { src: 'https://scontent.cdninstagram.com/post.jpg' }));
  assert.equal(extractPostInfo(gridTile), null);
  assert.equal(extractPostInfo(null), null);
  assert.equal(extractPostInfo(h('article', {}, h('div', {}, 'no links'))), null);
});
